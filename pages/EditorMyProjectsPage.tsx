import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { EditorLayout } from '../components/EditorLayout';
import { Button } from '../components/Button';
import { Briefcase, Calendar, DollarSign, Send, MessageSquare, Clock } from 'lucide-react';
import { Project } from '../types';
import { startConversation } from '../lib/chat';
import { fetchEditorPendingProjects, submitProjectWork, subscribeToAllProjects } from '../services/projectService';
import { supabase } from '../lib/supabase';

const EditorMyProjectsPage: React.FC = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [submissionUrls, setSubmissionUrls] = useState<Record<string, string>>({});
  const [submissionNotes, setSubmissionNotes] = useState<Record<string, string>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [clientNames, setClientNames] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!loading) {
        if (!user) {
            navigate('/login-editor');
            return;
        }
        if (user.role !== 'editor' && user.role !== 'admin') {
            navigate('/');
            return;
        }
        fetchMyProjects();
        
        // Subscribe to real-time updates
        const subscription = subscribeToAllProjects((payload) => {
            console.log('Project change detected:', payload);
            fetchMyProjects();
        });

        return () => {
            subscription.unsubscribe();
        };
    }
  }, [user, loading, navigate]);

  const fetchMyProjects = async () => {
    if (!user) return;
    
    try {
        const pendingProjects = await fetchEditorPendingProjects(user.id);
        setProjects(pendingProjects);

        // Fetch client names
        if (pendingProjects.length > 0) {
            const clientIds = [...new Set(pendingProjects.map(p => p.client_id))];
            const { data: profilesData } = await supabase
                .from('profiles')
                .select('id, name')
                .in('id', clientIds);
            
            if (profilesData) {
                const namesMap: Record<string, string> = {};
                profilesData.forEach(p => { namesMap[p.id] = p.name; });
                setClientNames(namesMap);
            }
        }
    } catch (error) {
        console.error('Error fetching projects:', error);
    }
  };

  const handleSubmitWork = async (id: string) => {
    const url = submissionUrls[id];
    if (!url) {
        alert('Please provide a submission URL');
        return;
    }
    
    setLoadingId(id);
    try {
        const result = await submitProjectWork(id, url, submissionNotes[id]);
        
        if (result.success) {
            // Remove from pending list
            setProjects(prev => prev.filter(p => p.id !== id));
            alert('Work submitted successfully! The client will review it.');
        } else {
            alert(result.message || 'Failed to submit work');
        }
    } catch(e) { 
        console.error(e);
        alert('An error occurred while submitting work');
    } finally {
        setLoadingId(null);
    }
  };

  const handleChatClick = async (clientId: string, projectId: string) => {
      if (!user) return;
      try {
          const chatId = await startConversation(clientId, user.id);
          navigate(`/editor/chat?chat_id=${chatId}`);
      } catch (error) {
          console.error('Failed to start chat:', error);
          alert('Failed to start chat. Please try again.');
      }
  };

  return (
    <EditorLayout title="My Projects" subtitle="Manage your pending projects.">
        <div className="grid gap-6">
            {projects.length === 0 ? (
                <div className="text-center py-20 bg-slate-800/30 rounded-2xl border border-dashed border-white/10">
                    <Briefcase className="h-12 w-12 text-slate-600 mx-auto mb-4" />
                    <p className="text-slate-400 mb-4">You have no pending projects.</p>
                    <Button onClick={() => navigate('/editor/find-projects')}>Find Projects</Button>
                </div>
            ) : (
                projects.map(project => (
                    <div key={project.id} className="glass p-6 rounded-xl border border-purple-500/20 relative">
                        <div className="flex flex-col md:flex-row justify-between md:items-start gap-4 mb-6">
                            <div className="flex-1">
                                <h3 className="text-xl font-bold text-white mb-2">{project.title}</h3>
                                <div className="flex flex-wrap gap-4 text-sm text-slate-400">
                                    <span className="flex items-center text-green-400 bg-green-900/20 px-2 py-0.5 rounded">
                                        <DollarSign className="h-3 w-3 mr-1" /> {project.budget}
                                    </span>
                                    <span className="flex items-center">
                                        <Calendar className="h-3 w-3 mr-1" /> Deadline: {project.deadline}
                                    </span>
                                    {clientNames[project.client_id] && (
                                        <span className="flex items-center text-purple-400">
                                            Client: {clientNames[project.client_id]}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="flex flex-col items-end gap-2">
                                <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-amber-500/20 text-amber-400 border border-amber-500/30 self-start flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    Pending Review
                                </span>
                                <button 
                                    onClick={() => handleChatClick(project.client_id, project.id)}
                                    className="flex items-center text-xs font-medium text-purple-400 hover:text-purple-300 transition-colors bg-purple-500/10 hover:bg-purple-500/20 px-3 py-1.5 rounded-lg border border-purple-500/20"
                                >
                                    <MessageSquare className="h-3 w-3 mr-1.5" />
                                    Chat with Client
                                </button>
                            </div>
                        </div>
                        
                        <div className="bg-slate-900/50 p-4 rounded-lg border border-white/5 mb-6">
                            <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">{project.description}</p>
                        </div>

                        <div className="bg-slate-800 p-4 rounded-lg border border-slate-700">
                            <label className="block text-xs font-bold text-slate-400 uppercase mb-2">
                                Submit Your Work
                            </label>
                            <div className="flex flex-col gap-3">
                                <input 
                                    type="text" 
                                    placeholder="Paste your Google Drive / Dropbox link here..." 
                                    className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-sm text-white focus:border-purple-500 focus:outline-none placeholder-slate-600"
                                    value={submissionUrls[project.id] || ''}
                                    onChange={(e) => setSubmissionUrls(prev => ({ ...prev, [project.id]: e.target.value }))}
                                />
                                <textarea 
                                    placeholder="Add notes about your submission (optional)..." 
                                    className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-sm text-white focus:border-purple-500 focus:outline-none placeholder-slate-600 min-h-[80px]"
                                    value={submissionNotes[project.id] || ''}
                                    onChange={(e) => setSubmissionNotes(prev => ({ ...prev, [project.id]: e.target.value }))}
                                />
                                <Button 
                                    onClick={() => handleSubmitWork(project.id)}
                                    disabled={!submissionUrls[project.id] || loadingId === project.id}
                                    className="bg-green-600 hover:bg-green-700 border-none whitespace-nowrap"
                                >
                                    {loadingId === project.id ? 'Submitting...' : 'Submit for Review'}
                                    <Send className="ml-2 h-4 w-4" />
                                </Button>
                            </div>
                            <p className="text-xs text-slate-500 mt-2">
                                * Ensure the link is accessible. The client will review your work and either approve or request changes.
                            </p>
                        </div>
                    </div>
                ))
            )}
        </div>
    </EditorLayout>
  );
};

export default EditorMyProjectsPage;
