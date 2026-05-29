import os
import jwt
from datetime import datetime, timedelta
from functools import wraps
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from dotenv import load_dotenv
from flask import Flask, request, jsonify, send_from_directory, g
from flask_cors import CORS
from sqlalchemy.pool import NullPool
from werkzeug.utils import secure_filename
from models import db, Project, NodeType, Node, Relationship, Attachment, Tag, User

# Load .env for local development
load_dotenv()

app = Flask(__name__)
CORS(app)

# Configuration
BASE_DIR = os.path.abspath(os.path.dirname(__file__))

def normalize_database_url(database_url):
    if not database_url:
        raise RuntimeError("DATABASE_URL environment variable is required")

    normalized = database_url.strip()
    if normalized.startswith('sqlite:'):
        return normalized
    if normalized.startswith('postgres://'):
        normalized = normalized.replace('postgres://', 'postgresql://', 1)

    parts = urlsplit(normalized)
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    query.pop('pgbouncer', None)

    if parts.hostname and 'supabase.com' in parts.hostname and 'sslmode' not in query:
        query['sslmode'] = 'require'

    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))

db_uri = normalize_database_url(os.environ.get('DATABASE_URL'))
app.config['SQLALCHEMY_DATABASE_URI'] = db_uri
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
if os.environ.get('VERCEL') and not os.environ.get('JWT_SECRET'):
    raise RuntimeError("JWT_SECRET environment variable is required on Vercel")
app.config['SECRET_KEY'] = os.environ.get('JWT_SECRET', 'local-dev-only-secret')

if os.environ.get('VERCEL'):
    default_upload_folder = '/tmp/project-tree-os-uploads'
else:
    default_upload_folder = os.path.join(BASE_DIR, 'uploads')
app.config['UPLOAD_FOLDER'] = os.environ.get('UPLOAD_FOLDER', default_upload_folder)
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024  # 50MB max file size

connect_args = {}

app.config['SQLALCHEMY_ENGINE_OPTIONS'] = {
    'poolclass': NullPool,
    'pool_pre_ping': True,
    'connect_args': connect_args
}

db.init_app(app)

# Ensure uploads directory exists
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)


@app.route('/api/health', methods=['GET'])
def health_check():
    try:
        # Verify db connectivity
        db.session.execute(db.text('SELECT 1'))
        return jsonify({
            'status': 'healthy',
            'database': 'connected',
            'timestamp': datetime.utcnow().isoformat()
        }), 200
    except Exception as e:
        return jsonify({
            'status': 'unhealthy',
            'database': 'error',
            'error': str(e),
            'timestamp': datetime.utcnow().isoformat()
        }), 500

# Helper: Default node types
DEFAULT_NODE_TYPES = [
    {'name': 'Idea', 'icon': 'Lightbulb', 'color_accent': '#eab308'},
    {'name': 'Feature', 'icon': 'Cpu', 'color_accent': '#3b82f6'},
    {'name': 'Goal', 'icon': 'Flag', 'color_accent': '#22c55e'},
    {'name': 'Research', 'icon': 'BookOpen', 'color_accent': '#a855f7'},
    {'name': 'Architecture', 'icon': 'Layers', 'color_accent': '#ec4899'},
    {'name': 'Task', 'icon': 'CheckSquare', 'color_accent': '#06b6d4'},
    {'name': 'Bug', 'icon': 'Bug', 'color_accent': '#ef4444'},
    {'name': 'Notes', 'icon': 'FileText', 'color_accent': '#f97316'},
    {'name': 'File Hub', 'icon': 'FolderOpen', 'color_accent': '#64748b'}
]

def seed_db():
    if NodeType.query.count() == 0:
        for nt in DEFAULT_NODE_TYPES:
            db.session.add(NodeType(name=nt['name'], icon=nt['icon'], color_accent=nt['color_accent']))
        db.session.commit()


def create_auth_token(user):
    return jwt.encode({
        'user_id': user.id,
        'exp': datetime.utcnow() + timedelta(days=7)
    }, app.config['SECRET_KEY'], algorithm="HS256")

# --- AUTH DECORATOR ---
def token_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        token = None
        if 'Authorization' in request.headers:
            parts = request.headers['Authorization'].split()
            if len(parts) == 2 and parts[0] == 'Bearer':
                token = parts[1]
                
        if not token:
            return jsonify({'error': 'Token is missing'}), 401
            
        try:
            data = jwt.decode(token, app.config['SECRET_KEY'], algorithms=["HS256"])
            current_user = User.query.get(data['user_id'])
            if not current_user:
                raise Exception("User not found")
            g.user = current_user
        except Exception as e:
            return jsonify({'error': 'Token is invalid or expired'}), 401
            
        return f(*args, **kwargs)
    return decorated


def get_token_from_request():
    auth_header = request.headers.get('Authorization', '')
    parts = auth_header.split()
    if len(parts) == 2 and parts[0] == 'Bearer':
        return parts[1]
    return request.args.get('token')


def load_user_from_token(token):
    data = jwt.decode(token, app.config['SECRET_KEY'], algorithms=["HS256"])
    return User.query.get(data['user_id'])

# --- AUTHENTICATION ROUTES ---
@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.json or {}
    username = (data.get('username') or '').strip()
    password = data.get('password')
    
    if not username or not password:
        return jsonify({'error': 'Username and password required'}), 400
    if len(password) < 8:
        return jsonify({'error': 'Password must be at least 8 characters'}), 400
        
    if User.query.filter_by(username=username).first():
        return jsonify({'error': 'Username already exists'}), 400
        
    new_user = User(username=username)
    new_user.set_password(password)
    db.session.add(new_user)
    db.session.commit()
    
    token = create_auth_token(new_user)
    
    return jsonify({'token': token, 'user': new_user.to_dict()}), 201

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json or {}
    username = (data.get('username') or '').strip()
    password = data.get('password')
    
    user = User.query.filter_by(username=username).first()
    if not user or not user.check_password(password):
        return jsonify({'error': 'Invalid username or password'}), 401
        
    token = create_auth_token(user)
    
    return jsonify({'token': token, 'user': user.to_dict()}), 200

@app.route('/api/auth/me', methods=['GET'])
@token_required
def get_me():
    return jsonify({'user': g.user.to_dict()}), 200


# --- PROJECTS ROUTES ---
@app.route('/api/projects', methods=['GET'])
@token_required
def get_projects():
    projects = Project.query.filter_by(user_id=g.user.id).order_by(Project.created_at.desc()).all()
    return jsonify([p.to_dict() for p in projects])

@app.route('/api/projects/<int:project_id>', methods=['GET'])
@token_required
def get_project(project_id):
    project = Project.query.filter_by(id=project_id, user_id=g.user.id).first_or_404()
    nodes = Node.query.filter_by(project_id=project_id).all()
    relationships = Relationship.query.filter_by(project_id=project_id).all()
    
    return jsonify({
        'project': project.to_dict(),
        'nodes': [n.to_dict() for n in nodes],
        'relationships': [r.to_dict() for r in relationships]
    })

@app.route('/api/projects', methods=['POST'])
@token_required
def create_project():
    data = request.json or {}
    name = data.get('name')
    if not name:
        return jsonify({'error': 'Name is required'}), 400
    
    description = data.get('description', '')
    root_mode = data.get('root_mode', 'single')
    template = data.get('template')

    project = Project(name=name, description=description, root_mode=root_mode, user_id=g.user.id)
    db.session.add(project)
    db.session.commit()

    if template:
        generate_template_nodes(project.id, template)

    return jsonify(project.to_dict()), 201

def generate_template_nodes(project_id, template_name):
    types_map = {nt.name: nt.id for nt in NodeType.query.all()}
    
    templates = {
        'AI Project': {
            'root': ('AI Agent Project', 'Idea'),
            'children': [
                ('System Architecture', 'Architecture'),
                ('Model Research', 'Research'),
                ('Fine-tuning Pipeline', 'Feature'),
                ('Evaluation Benchmarks', 'Goal')
            ]
        },
        'Startup Planning': {
            'root': ('Startup Plan', 'Goal'),
            'children': [
                ('Market Analysis', 'Research'),
                ('MVP Core Features', 'Feature'),
                ('Funding Strategy', 'Idea'),
                ('Launch Tasks', 'Task')
            ]
        },
        'Research System': {
            'root': ('Research Hub', 'Research'),
            'children': [
                ('Literature Review', 'Notes'),
                ('Hypothesis Generation', 'Idea'),
                ('Experiments Log', 'Task')
            ]
        },
        'Software Architecture': {
            'root': ('System Design', 'Architecture'),
            'children': [
                ('Database Schema', 'Architecture'),
                ('API Endpoints Design', 'Feature'),
                ('Docker Deployment', 'Task')
            ]
        },
        'Personal Knowledge Tree': {
            'root': ('Personal Knowledge Graph', 'Notes'),
            'children': [
                ('Interesting Reads', 'Notes'),
                ('Career Roadmap', 'Goal'),
                ('Side Projects Ideas', 'Idea')
            ]
        }
    }

    cfg = templates.get(template_name)
    if not cfg:
        return

    root_title, root_type_name = cfg['root']
    root_type_id = types_map.get(root_type_name, types_map.get('Idea'))
    root_node = Node(
        project_id=project_id,
        title=root_title,
        node_type_id=root_type_id,
        position_x=400,
        position_y=100
    )
    db.session.add(root_node)
    db.session.commit()

    for idx, (title, type_name) in enumerate(cfg['children']):
        type_id = types_map.get(type_name, types_map.get('Task'))
        child = Node(
            project_id=project_id,
            parent_id=root_node.id,
            title=title,
            node_type_id=type_id,
            position_x=150 + idx * 200,
            position_y=280
        )
        db.session.add(child)
    
    db.session.commit()

@app.route('/api/projects/<int:project_id>', methods=['DELETE'])
@token_required
def delete_project(project_id):
    project = Project.query.filter_by(id=project_id, user_id=g.user.id).first_or_404()
    
    nodes = Node.query.filter_by(project_id=project_id).all()
    for node in nodes:
        for attachment in node.attachments:
            if os.path.exists(attachment.filepath):
                try:
                    os.remove(attachment.filepath)
                except Exception:
                    pass

    db.session.delete(project)
    db.session.commit()
    return jsonify({'success': True})


# --- NODE ROUTES ---
def verify_project_ownership(project_id):
    return Project.query.filter_by(id=project_id, user_id=g.user.id).first() is not None

def verify_node_ownership(node_id):
    node = Node.query.get(node_id)
    if not node:
        return False
    return verify_project_ownership(node.project_id)


@app.route('/api/projects/<int:project_id>/nodes', methods=['POST'])
@token_required
def create_node(project_id):
    if not verify_project_ownership(project_id):
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.json or {}
    title = data.get('title', 'New Node')
    node_type_id = data.get('node_type_id')
    parent_id = data.get('parent_id')
    if parent_id is not None:
        parent = Node.query.get(parent_id)
        if not parent or parent.project_id != project_id:
            return jsonify({'error': 'Parent node does not belong to this project'}), 400
    
    if not node_type_id:
        default_type = NodeType.query.filter_by(name='Idea').first()
        node_type_id = default_type.id if default_type else 1

    project = Project.query.filter_by(id=project_id, user_id=g.user.id).first()
    if not project:
        return jsonify({'error': 'Unauthorized'}), 403
    if project.root_mode == 'single' and not parent_id:
        existing_roots = Node.query.filter_by(project_id=project_id, parent_id=None).count()
        if existing_roots >= 1:
            return jsonify({'error': 'This project is configured as a single-root tree. A parent node must be specified.'}), 400

    position_x = data.get('position_x', 250)
    position_y = data.get('position_y', 250)

    node = Node(
        project_id=project_id,
        parent_id=parent_id,
        title=title,
        node_type_id=node_type_id,
        position_x=position_x,
        position_y=position_y
    )
    db.session.add(node)
    db.session.commit()
    
    return jsonify(node.to_dict()), 201

@app.route('/api/nodes/<int:node_id>', methods=['PUT'])
@token_required
def update_node(node_id):
    if not verify_node_ownership(node_id):
        return jsonify({'error': 'Unauthorized'}), 403

    node = Node.query.get(node_id)
    data = request.json or {}
    
    if 'title' in data:
        node.title = data['title']
    if 'node_type_id' in data:
        node.node_type_id = data['node_type_id']
    if 'parent_id' in data:
        new_parent = data['parent_id']
        if new_parent == node.id:
            return jsonify({'error': 'Node cannot be its own parent'}), 400
        if new_parent is not None:
            parent = Node.query.get(new_parent)
            if not parent or parent.project_id != node.project_id:
                return jsonify({'error': 'Parent node does not belong to this project'}), 400
        node.parent_id = new_parent
    if 'markdown_content' in data:
        node.markdown_content = data['markdown_content']
    if 'position_x' in data:
        node.position_x = float(data['position_x'])
    if 'position_y' in data:
        node.position_y = float(data['position_y'])
    if 'is_expanded' in data:
        node.is_expanded = bool(data['is_expanded'])
        
    if 'tags' in data:
        tags_list = data['tags']
        node.tags = []
        for tname in tags_list:
            tname = tname.strip()
            if not tname:
                continue
            tag = Tag.query.filter_by(name=tname).first()
            if not tag:
                tag = Tag(name=tname)
                db.session.add(tag)
            node.tags.append(tag)

    db.session.commit()
    return jsonify(node.to_dict())

@app.route('/api/nodes/<int:node_id>', methods=['DELETE'])
@token_required
def delete_node(node_id):
    if not verify_node_ownership(node_id):
        return jsonify({'error': 'Unauthorized'}), 403

    node = Node.query.get(node_id)
    for attachment in node.attachments:
        if os.path.exists(attachment.filepath):
            try:
                os.remove(attachment.filepath)
            except Exception:
                pass
                
    db.session.delete(node)
    db.session.commit()
    return jsonify({'success': True})

@app.route('/api/nodes/<int:node_id>/duplicate', methods=['POST'])
@token_required
def duplicate_node(node_id):
    if not verify_node_ownership(node_id):
        return jsonify({'error': 'Unauthorized'}), 403

    node = Node.query.get(node_id)
    duplicated = Node(
        project_id=node.project_id,
        parent_id=node.parent_id,
        title=f"{node.title} (Copy)",
        node_type_id=node.node_type_id,
        markdown_content=node.markdown_content,
        position_x=node.position_x + 30,
        position_y=node.position_y + 30,
        is_expanded=node.is_expanded
    )
    duplicated.tags = list(node.tags)
    db.session.add(duplicated)
    db.session.commit()
    
    return jsonify(duplicated.to_dict()), 201


# --- RELATIONSHIPS ROUTES ---
@app.route('/api/projects/<int:project_id>/relationships', methods=['POST'])
@token_required
def create_relationship(project_id):
    if not verify_project_ownership(project_id):
        return jsonify({'error': 'Unauthorized'}), 403

    data = request.json or {}
    source_node_id = data.get('source_node_id')
    target_node_id = data.get('target_node_id')
    label = data.get('label', 'related to')

    if not source_node_id or not target_node_id:
        return jsonify({'error': 'Source and Target node IDs are required'}), 400

    source = Node.query.get(source_node_id)
    target = Node.query.get(target_node_id)
    if not source or not target or source.project_id != project_id or target.project_id != project_id:
        return jsonify({'error': 'Both nodes must belong to this project'}), 400

    existing = Relationship.query.filter_by(
        project_id=project_id,
        source_node_id=source_node_id,
        target_node_id=target_node_id
    ).first()
    
    if existing:
        existing.label = label
        db.session.commit()
        return jsonify(existing.to_dict())

    rel = Relationship(
        project_id=project_id,
        source_node_id=source_node_id,
        target_node_id=target_node_id,
        label=label
    )
    db.session.add(rel)
    db.session.commit()
    return jsonify(rel.to_dict()), 201

@app.route('/api/relationships/<int:relationship_id>', methods=['DELETE'])
@token_required
def delete_relationship(relationship_id):
    rel = Relationship.query.get_or_404(relationship_id)
    if not verify_project_ownership(rel.project_id):
        return jsonify({'error': 'Unauthorized'}), 403

    db.session.delete(rel)
    db.session.commit()
    return jsonify({'success': True})


# --- NODE TYPE ROUTES ---
@app.route('/api/node_types', methods=['GET'])
def get_node_types():
    types = NodeType.query.all()
    return jsonify([t.to_dict() for t in types])

@app.route('/api/node_types', methods=['POST'])
@token_required
def create_node_type():
    data = request.json or {}
    name = data.get('name')
    icon = data.get('icon', 'FileText')
    color_accent = data.get('color_accent', '#ffffff')
    
    if not name:
        return jsonify({'error': 'Name is required'}), 400
        
    existing = NodeType.query.filter_by(name=name).first()
    if existing:
        return jsonify({'error': f"Node type '{name}' already exists"}), 400

    nt = NodeType(name=name, icon=icon, color_accent=color_accent, is_custom=True)
    db.session.add(nt)
    db.session.commit()
    return jsonify(nt.to_dict()), 201


# --- ATTACHMENTS (FILE SYSTEM) ---
@app.route('/api/nodes/<int:node_id>/attachments', methods=['POST'])
@token_required
def upload_file(node_id):
    if not verify_node_ownership(node_id):
        return jsonify({'error': 'Unauthorized'}), 403

    node = Node.query.get(node_id)
    if 'file' not in request.files:
        return jsonify({'error': 'No file segment found'}), 400
        
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'Empty filename'}), 400

    orig_filename = secure_filename(file.filename)
    filename_db = f"{node_id}_{orig_filename}"
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename_db)
    
    file.save(filepath)
    
    attachment = Attachment(
        node_id=node_id,
        filename=orig_filename,
        filepath=filepath,
        mime_type=file.content_type,
        file_size=os.path.getsize(filepath)
    )
    db.session.add(attachment)
    db.session.commit()
    
    return jsonify(attachment.to_dict()), 201

@app.route('/api/attachments/<int:attachment_id>', methods=['DELETE'])
@token_required
def delete_attachment(attachment_id):
    attachment = Attachment.query.get_or_404(attachment_id)
    if not verify_node_ownership(attachment.node_id):
        return jsonify({'error': 'Unauthorized'}), 403

    if os.path.exists(attachment.filepath):
        try:
            os.remove(attachment.filepath)
        except Exception:
            pass
            
    db.session.delete(attachment)
    db.session.commit()
    return jsonify({'success': True})

@app.route('/api/attachments/<int:attachment_id>/download', methods=['GET'])
def download_attachment(attachment_id):
    attachment = Attachment.query.get_or_404(attachment_id)
    token = get_token_from_request()
    if not token:
        return jsonify({'error': 'Token is missing'}), 401
    try:
        user = load_user_from_token(token)
    except Exception:
        return jsonify({'error': 'Token is invalid or expired'}), 401
    if not user:
        return jsonify({'error': 'Token is invalid or expired'}), 401
    project = attachment.node.project
    if project.user_id != user.id:
        return jsonify({'error': 'Unauthorized'}), 403

    directory = os.path.dirname(attachment.filepath)
    filename = os.path.basename(attachment.filepath)
    return send_from_directory(directory, filename, as_attachment=True, download_name=attachment.filename)

# --- STARTUP INITIALIZATION ---
# Create tables (if they don't exist) and seed default node types
with app.app_context():
    db.create_all()
    seed_db()

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)
