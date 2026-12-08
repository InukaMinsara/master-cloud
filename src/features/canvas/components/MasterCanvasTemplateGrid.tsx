import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  FilePlus,
  TrendingUp,
  Target,
  Cpu,
  CheckSquare,
  GraduationCap,
  UserCheck,
  ChevronRight,
  LayoutTemplate,
} from 'lucide-react';
import { DOCUMENT_TEMPLATES } from '../templates';
import { DocumentTemplate } from '../types';

export const MasterCanvasTemplateGrid: React.FC = () => {
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const categories = [
    { id: 'all', label: 'All Templates' },
    { id: 'business', label: 'Business & Reports' },
    { id: 'technical', label: 'Technical & Engineering' },
    { id: 'notes', label: 'Notes & Agendas' },
    { id: 'academic', label: 'Academic' },
    { id: 'personal', label: 'Personal & CV' },
  ];

  const filteredTemplates = DOCUMENT_TEMPLATES.filter((tpl) => {
    if (selectedCategory === 'all') return true;
    return tpl.category === selectedCategory;
  });

  const getTemplateIcon = (name: string) => {
    switch (name) {
      case 'TrendingUp':
        return <TrendingUp className="h-5 w-5 text-blue-500" />;
      case 'Target':
        return <Target className="h-5 w-5 text-emerald-500" />;
      case 'Cpu':
        return <Cpu className="h-5 w-5 text-purple-500" />;
      case 'CheckSquare':
        return <CheckSquare className="h-5 w-5 text-amber-500" />;
      case 'GraduationCap':
        return <GraduationCap className="h-5 w-5 text-rose-500" />;
      case 'UserCheck':
        return <UserCheck className="h-5 w-5 text-cyan-500" />;
      default:
        return <FilePlus className="h-5 w-5 text-primary" />;
    }
  };

  const handleSelectTemplate = (template: DocumentTemplate) => {
    navigate(`/canvas/docs?template=${template.id}`);
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
          <LayoutTemplate className="h-4 w-4 text-primary" /> Start a New Document
        </h2>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-colors whitespace-nowrap ${
                selectedCategory === cat.id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary/60 text-muted-foreground hover:bg-secondary hover:text-foreground'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Templates Carousel / Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {filteredTemplates.map((template) => (
          <div
            key={template.id}
            onClick={() => handleSelectTemplate(template)}
            className="group flex flex-col rounded-2xl border border-border/80 bg-card hover:border-primary/50 hover:shadow-lg transition-all duration-200 cursor-pointer overflow-hidden p-3"
          >
            {/* Visual Thumbnail Preview */}
            <div
              className={`w-full aspect-[3/4] rounded-xl bg-gradient-to-br ${template.thumbnailGradient} border border-border/40 flex flex-col items-center justify-center p-3 relative group-hover:scale-[1.02] transition-transform`}
            >
              <div className="p-2.5 rounded-xl bg-background/80 backdrop-blur-xs shadow-xs mb-2">
                {getTemplateIcon(template.iconName)}
              </div>
              <span className="text-[10px] font-bold text-center text-foreground line-clamp-2 px-1">
                {template.title}
              </span>
            </div>

            <div className="mt-2.5">
              <span className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors block truncate">
                {template.title}
              </span>
              <span className="text-[10px] text-muted-foreground line-clamp-1 mt-0.5">
                {template.description}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
