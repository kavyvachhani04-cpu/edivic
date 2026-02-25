import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ClientLayout } from '../components/ClientLayout';
import { Button } from '../components/Button';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { RatingModal } from '../components/RatingModal';
import { Briefcase, Calendar, User, Clock, Trash2, XCircle, CheckCircle, ExternalLink, AlertCircle } from 'lucide-react';
import { Project } from '../types';
import { fetchClientProjectsForReview, rejectProject, approveProject, subscribeToAllProjects } from '../services/projectService';
import { supabase } from '../lib/supabase';

const ClientMyProjectsPage: React.FC = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [editorNames, setEditorNames] = useState<Record<string, string>>({});
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [projectToReject, setProjectToReject] = useState<string | null>(null);
  const [projectToApprove, setProjectToApprove] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (!loading) {
        if (!user || (user.role !== 'client' && user.role !== 'admin')) {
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
        const reviewProjects = await fetchClientProjectsForReview(user.id);
        setProjects(reviewProjects);

        // Fetch Assigned Editor Names
        const editorIds = [...new Set(reviewProjects.filter(p => p.editor_id).map(p => p.editor_id))];
        if (editorIds.length > 0) {
            const { data: profiles } = await supabase
                .from('profiles')
                .select('id, name')
                .in('id', editorIds as string[]);
            
            if (profiles) {
                const map: Record<string, string> = {};
                profiles.forEach(p => map[p.id] = p.name);
                setEditorNames(map);
            }
        }
    } catch (err) {
        console.error('Error fetching projects:', err);
    }
  };

  const handleRejectClick = (projectId: string) => {
    setProjectToReject(projectId);
    setRejectionReason('');
    setIsRejectModalOpen(true);
  };

  const handleApproveClick = (projectId: string) => {
    setProjectToApprove(projectId);
    setIsApproveModalOpen(true);
  };

  const confirmReject = async () => {
    if (!projectToReject || !user) return;
    
    setIsProcessing(true);
    try {
        const result = await rejectProject(projectToReject, user.id, rejectionReason);
        
        if (result.success) {
            // Remove from list
            setProjects(prev => prev.filter(p => p.id !== projectToReject));
            setIsRejectModalOpen(false);
            setProjectToReject(null);
            alert('Project rejected and reopened for other editors');
        } else {
            alert(result.message || 'Failed to reject project');
        }
    } catch (error) {
        console.error('Error rejecting project:', error);
        alert('Failed to reject project. Please try again.');
    } finally {
        setIsProcessing(false);
    }
  };

  const handleApproveWithRating = async (rating: number, feedback: string) => {
    if (!projectToApprove || !user) return;
    
    setIsProcessing(true);
    try {
        const result = await approveProject(projectToApprove, user.id, rating, feedback);
        
        if (result.success) {
            // Remove from list
            setProjects(prev => prev.filter(p => p.id !== projectToApprove));
            setIsApproveModalOpen(false);
            setProjectToApprove(null);
            alert('Project approved successfully!');
        } else {
            alert(result.message || 'Failed to approve project');
        }
    } catch (error) {
        console.error('Error approving project:', error);
        alert('Failed to approve project. Please try again.');
    } finally {
        setIsProcessing(false);
    }
  };

  return (
    <ClientLayout title="Projects for Review" subtitle="Review and approve editor submissions.">
        <div className="grid gap-6">
            {projects.length === 0 ? (
                <div className="text-center py-20 bg-slate-800/30 rounded-2xl border border-dashed border-white/10">
                    <Briefcase className="h-12 w-12 text-slate-600 mx-auto mb-4" />
                    <p className="text-slate-400 mb-4">No projects pending review.</p>
                    <Button onClick={() => navigate('/client/post-project')}>Post a Project</Button>
                </div>
            ) : (
                projects.map(project => (
                    <div key={project.id} className={`glass p-6 rounded-xl border transition-all ${
                        project.status === 'submitted' 
                            ? 'border-green-500/30 bg-green-500/5' 
                            : 'border-amber-500/20'
                    }`}>
                        <div className="flex justify-between items-start mb-4">
                            <div className="flex-1">
                                <h3 className="text-xl font-bold text-white">{project.title}</h3>
                                <div className="flex gap-4 mt-2 text-sm text-slate-400">
                                    <span className="flex items-center"><Briefcase className="h-4 w-4 mr-1 text-primary-400" /> {project.budget}</span>
                                    <span className="flex items-center"><Calendar className="h-4 w-4 mr-1 text-primary-400" /> {project.deadline}</span>
                                </div>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide border ${
                                project.status === 'submitted' 
                                    ? 'bg-green-500/10 text-green-400 border-green-500/20' 
                                    : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                            }`}>
                                {project.status === 'submitted' ? 'Ready for Review' : 'In Progress'}
                            </span>
                        </div>
                        
                        <p className="text-slate-300 text-sm mb-4 line-clamp-2">{project.description}</p>
                        
                        {project.editor_id && (
                            <div className="flex items-center text-sm text-white mb-4 bg-slate-800/50 p-3 rounded-lg">
                                <User className="h-4 w-4 mr-2 text-primary-400" />
                                Editor: <span className="font-bold ml-1">{editorNames[project.editor_id] || 'Assigned'}</span>
                            </div>
                        )}

                        {project.status === 'submitted' && project.submission_url && (
                            <div className="bg-slate-800 p-4 rounded-lg border border-slate-700 mb-4">
                                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">
                                    Submitted Work
                                </label>
                                <a 
                                    href={project.submission_url} 
                                    target="_blank" 
                                    rel="noopener noreferrer"
                                    className="flex items-center text-blue-400 hover:text-blue-300 transition-colors text-sm"
                                >
                                    <ExternalLink className="h-4 w-4 mr-2" />
                                    View Submission
                                </a>
                            </div>
                        )}
                        
                        <div className="pt-4 border-t border-white/5 flex items-center justify-between">
                            <div className="text-xs text-slate-500">
                                {project.status === 'submitted' 
                                    ? `Submitted: ${new Date(project.project_submitted_at || '').toLocaleDateString()}`
                                    : `Accepted: ${new Date(project.project_accepted_at || '').toLocaleDateString()}`
                                }
                            </div>
                            
                            <div className="flex items-center gap-3">
                                {project.status === 'submitted' ? (
                                    <>
                                        <Button 
                                            size="sm" 
                                            className="bg-green-600 hover:bg-green-700 border-none h-8 px-4"
                                            onClick={() => handleApproveClick(project.id)}
                                            disabled={isProcessing}
                                        >
                                            <CheckCircle className="h-3 w-3 mr-1" /> Approve
                                        </Button>
                                        <Button 
                                            size="sm" 
                                            variant="outline" 
                                            className="text-red-400 hover:text-red-300 border-red-500/20 hover:bg-red-500/10 h-8 px-4"
                                            onClick={() => handleRejectClick(project.id)}
                                            disabled={isProcessing}
                                        >
                                            <XCircle className="h-3 w-3 mr-1" /> Reject
                                        </Button>
                                    </>
                                ) : (
                                    <div className="flex items-center text-sm text-amber-500">
                                        <Clock className="h-4 w-4 mr-2" /> Waiting for submission...
                                    </div>
                                )}
                            </div>
                        </div>

                        {project.rejection_count && project.rejection_count > 0 && (
                            <div className="mt-4 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 flex items-start gap-2">
                                <AlertCircle className="h-4 w-4 text-amber-400 mt-0.5 flex-shrink-0" />
                                <p className="text-xs text-amber-300">
                                    This project has been rejected {project.rejection_count} time(s) previously.
                                </p>
                            </div>
                        )}
                    </div>
                ))
            )}
        </div>

        {/* Reject Modal */}
        <ConfirmationModal
            isOpen={isRejectModalOpen}
            onClose={() => setIsRejectModalOpen(false)}
            onConfirm={confirmReject}
            title="Reject Project Submission"
            message="Are you sure you want to reject this submission? The project will be reopened for other editors to accept."
            confirmText="Yes, Reject"
            isDestructive={true}
            isLoading={isProcessing}
        >
            <div className="mt-4">
                <label className="block text-sm font-medium text-slate-300 mb-2">
                    Rejection Reason (optional)
                </label>
                <textarea
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Explain why you're rejecting this submission..."
                    className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2 text-sm text-white focus:border-red-500 focus:outline-none placeholder-slate-500 min-h-[100px]"
                />
            </div>
        </ConfirmationModal>

        {/* Approve Modal with Rating */}
        <RatingModal
            isOpen={isApproveModalOpen}
            onClose={() => setIsApproveModalOpen(false)}
            onSubmit={handleApproveWithRating}
            isLoading={isProcessing}
        />
    </ClientLayout>
  );
};

export default ClientMyProjectsPage;