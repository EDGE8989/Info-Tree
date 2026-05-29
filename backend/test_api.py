import unittest
import json
import os

# Use an in-memory SQLite database for the tests
os.environ['DATABASE_URL'] = 'sqlite:///:memory:'

from app import app, db, User, Project, Node, NodeType, DEFAULT_NODE_TYPES, seed_db

class TestAPI(unittest.TestCase):
    def setUp(self):
        # Configure app for testing
        app.config['TESTING'] = True
        app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'
        app.config['SECRET_KEY'] = 'test-secret-key'
        
        self.client = app.test_client()
        
        with app.app_context():
            db.create_all()
            seed_db()

    def tearDown(self):
        with app.app_context():
            db.session.remove()
            db.drop_all()

    def test_health_check(self):
        response = self.client.get('/api/health')
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.data)
        self.assertEqual(data['status'], 'healthy')
        self.assertEqual(data['database'], 'connected')

    def test_auth_flows(self):
        # 1. Test register validation (short password)
        resp = self.client.post('/api/auth/register', json={
            'username': 'testuser',
            'password': '123'
        })
        self.assertEqual(resp.status_code, 400)
        self.assertIn('Password must be at least 8 characters', json.loads(resp.data)['error'])

        # 2. Test successful register
        resp = self.client.post('/api/auth/register', json={
            'username': 'testuser',
            'password': 'password123'
        })
        self.assertEqual(resp.status_code, 201)
        data = json.loads(resp.data)
        self.assertIn('token', data)
        self.assertEqual(data['user']['username'], 'testuser')
        token = data['token']

        # 3. Test duplicate register
        resp = self.client.post('/api/auth/register', json={
            'username': 'testuser',
            'password': 'password123'
        })
        self.assertEqual(resp.status_code, 400)
        self.assertIn('Username already exists', json.loads(resp.data)['error'])

        # 4. Test login failure
        resp = self.client.post('/api/auth/login', json={
            'username': 'testuser',
            'password': 'wrongpassword'
        })
        self.assertEqual(resp.status_code, 401)

        # 5. Test login success
        resp = self.client.post('/api/auth/login', json={
            'username': 'testuser',
            'password': 'password123'
        })
        self.assertEqual(resp.status_code, 200)
        login_data = json.loads(resp.data)
        self.assertIn('token', login_data)

        # 6. Test auth/me unauthorized
        resp = self.client.get('/api/auth/me')
        self.assertEqual(resp.status_code, 401)

        # 7. Test auth/me success
        resp = self.client.get('/api/auth/me', headers={
            'Authorization': f'Bearer {token}'
        })
        self.assertEqual(resp.status_code, 200)
        me_data = json.loads(resp.data)
        self.assertEqual(me_data['user']['username'], 'testuser')

    def test_project_crud(self):
        # Register and get token
        resp = self.client.post('/api/auth/register', json={
            'username': 'projuser',
            'password': 'password123'
        })
        token = json.loads(resp.data)['token']
        headers = {'Authorization': f'Bearer {token}'}

        # 1. Create project
        resp = self.client.post('/api/projects', headers=headers, json={
            'name': 'My Awesome Project',
            'description': 'A test project'
        })
        self.assertEqual(resp.status_code, 201)
        project_data = json.loads(resp.data)
        self.assertEqual(project_data['name'], 'My Awesome Project')
        project_id = project_data['id']

        # 2. Get projects
        resp = self.client.get('/api/projects', headers=headers)
        self.assertEqual(resp.status_code, 200)
        projects = json.loads(resp.data)
        self.assertEqual(len(projects), 1)
        self.assertEqual(projects[0]['name'], 'My Awesome Project')

        # 3. Get single project structure
        resp = self.client.get(f'/api/projects/{project_id}', headers=headers)
        self.assertEqual(resp.status_code, 200)
        structure = json.loads(resp.data)
        self.assertEqual(structure['project']['name'], 'My Awesome Project')
        self.assertEqual(len(structure['nodes']), 0)

        # 4. Delete project
        resp = self.client.delete(f'/api/projects/{project_id}', headers=headers)
        self.assertEqual(resp.status_code, 200)

        # 5. Verify project is deleted
        resp = self.client.get('/api/projects', headers=headers)
        self.assertEqual(len(json.loads(resp.data)), 0)

if __name__ == '__main__':
    unittest.main()
