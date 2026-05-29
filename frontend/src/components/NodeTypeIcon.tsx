import React from 'react';
import * as Icons from 'lucide-react';

interface NodeTypeIconProps {
  name: string;
  className?: string;
  size?: number;
  color?: string;
  style?: React.CSSProperties;
}

export const NodeTypeIcon: React.FC<NodeTypeIconProps> = ({ name, className = '', size = 16, color, style }) => {
  // Safe mapping of strings to Lucide React components
  const IconComponent = (Icons as any)[name] || Icons.FileText;
  return <IconComponent className={className} size={size} color={color} style={style} />;
};

export default NodeTypeIcon;
