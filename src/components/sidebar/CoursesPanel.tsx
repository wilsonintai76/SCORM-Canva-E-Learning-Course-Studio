import React, { useRef, useState } from 'react';
import { useCourseStore } from '../../store/courseStore';
import { COURSE_TEMPLATES } from '../../data/templates';
import { describeProject } from '../../services/projectLibrary';
import { saveBlobWithDialog } from '../../utils/saveFile';
import { formatBytes } from '../../media/mediaCleanup';
import {
  CheckCircle2,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';

export const CoursesPanel: React.FC = () => {
  const {
    course,
    projects,
    currentProjectId,
    isProjectBusy,
    saveCurrentProject,
    openProjectById,
    deleteProjectById,
    renameProjectById,
    duplicateProjectById,
    startNewCourse,
    backupAllProjects,
    restoreBackup,
  } = useCourseStore();

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isBusyWithBackup, setIsBusyWithBackup] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const startRename = (id: string, title: string) => {
    setRenamingId(id);
    setRenameValue(title);
  };

  const commitRename = async () => {
    if (!renamingId) return;
    const id = renamingId;
    const value = renameValue;
    setRenamingId(null);
    await renameProjectById(id, value);
  };

  const handleBackup = async () => {
    setIsBusyWithBackup(true);
    setBackupMessage(null);
    try {
      const blob = await backupAllProjects();
      await saveBlobWithDialog(blob, `scorm-canva-backup-${new Date().toISOString().slice(0, 10)}.zip`);
      setBackupMessage(`Backed up ${projects.length} course${projects.length === 1 ? '' : 's'} (${formatBytes(blob.size)}).`);
    } catch (error) {
      setBackupMessage(error instanceof Error ? error.message : 'Backup failed.');
    } finally {
      setIsBusyWithBackup(false);
    }
  };

  const handleRestore = async (file: File | undefined) => {
    if (!file) return;
    setIsBusyWithBackup(true);
    setBackupMessage(null);
    try {
      const result = await restoreBackup(file);
      setBackupMessage(
        `Restored ${result.restored} course${result.restored === 1 ? '' : 's'} and ${result.media} media file${
          result.media === 1 ? '' : 's'
        }.${result.warnings.length > 0 ? ` ${result.warnings.join('; ')}` : ''}`
      );
    } catch (error) {
      setBackupMessage(error instanceof Error ? error.message : 'Restore failed.');
    } finally {
      setIsBusyWithBackup(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] uppercase tracking-wider font-bold text-slate-400">My Courses</h4>
          <span className="text-[10px] text-slate-500">
            {projects.length} saved
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => void saveCurrentProject()}
            disabled={isProjectBusy}
            className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
              isProjectBusy
                ? 'border-slate-700 text-slate-500 cursor-wait'
                : 'border-slate-600 text-slate-200 hover:border-blue-500 hover:bg-slate-800 cursor-pointer'
            }`}
            title={currentProjectId ? 'Save changes to this course' : 'Save this course to My Courses'}
          >
            {isProjectBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FilePlus2 className="w-3.5 h-3.5" />}
            {currentProjectId ? 'Save' : 'Save course'}
          </button>
          <button
            onClick={() => void saveCurrentProject(true)}
            disabled={isProjectBusy}
            className="py-1.5 px-2 rounded-lg border border-slate-700 text-[11px] font-medium text-slate-300 hover:border-blue-500 hover:bg-slate-800 hover:text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            title="Save the open course as a new entry"
          >
            <Plus className="w-3.5 h-3.5" />
            Save as new
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => void handleBackup()}
            disabled={isBusyWithBackup || projects.length === 0}
            title="Download a .zip with every saved course and its media"
            className="py-1.5 px-2 rounded-lg border border-slate-700 text-[11px] font-medium text-slate-300 hover:border-emerald-500 hover:bg-slate-800 hover:text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isBusyWithBackup ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            Backup all
          </button>
          <button
            onClick={() => restoreInputRef.current?.click()}
            disabled={isBusyWithBackup}
            title="Restore courses from a backup .zip"
            className="py-1.5 px-2 rounded-lg border border-slate-700 text-[11px] font-medium text-slate-300 hover:border-emerald-500 hover:bg-slate-800 hover:text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            Restore
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void handleRestore(file);
            }}
          />
        </div>

        {backupMessage && (
          <p className="text-[10px] text-slate-400 px-1 leading-snug">{backupMessage}</p>
        )}

        {projects.length === 0 ? (
          <p className="text-[11px] text-slate-500 px-1 py-2">
            No saved courses yet. Press <span className="text-slate-300">Save course</span> to keep this one here.
          </p>
        ) : (
          <div className="space-y-2">
            {projects.map((project) => {
              const isCurrent = project.id === currentProjectId;
              const isRenaming = renamingId === project.id;
              const isConfirming = confirmDeleteId === project.id;

              return (
                <div
                  key={project.id}
                  className={`rounded-lg border px-2.5 py-2 transition-colors ${
                    isCurrent
                      ? 'border-blue-600 bg-blue-950/40'
                      : 'border-slate-700 bg-slate-800 hover:border-slate-500'
                  }`}
                >
                  {isRenaming ? (
                    <div className="space-y-1.5">
                      <input
                        autoFocus
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitRename();
                          if (e.key === 'Escape') setRenamingId(null);
                        }}
                        onBlur={() => void commitRename()}
                        className="w-full bg-slate-900 border border-blue-500 rounded px-1.5 py-1 text-[11px] text-slate-100 outline-none"
                      />
                      <p className="text-[9px] text-slate-500">Enter to save · Esc to cancel</p>
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => void openProjectById(project.id)}
                        className="w-full text-left cursor-pointer group"
                        title="Open this course"
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="text-[11px] font-semibold text-slate-100 truncate group-hover:text-white">
                            {project.title}
                          </span>
                          {isCurrent && <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                        </div>
                        <p className="text-[10px] text-slate-400 truncate">{describeProject(project)}</p>
                      </button>

                      {isConfirming ? (
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <button
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void deleteProjectById(project.id);
                            }}
                            className="flex-1 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="flex-1 py-1 rounded border border-slate-600 text-slate-300 text-[10px] hover:bg-slate-700 cursor-pointer"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 mt-1.5">
                          <button
                            onClick={() => void openProjectById(project.id)}
                            title="Open"
                            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
                          >
                            <FolderOpen className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => startRename(project.id, project.title)}
                            title="Rename"
                            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => void duplicateProjectById(project.id)}
                            title="Duplicate"
                            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(project.id)}
                            title="Delete"
                            className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-950 cursor-pointer ml-auto"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-3 pt-2 border-t border-slate-800">
        <h4 className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
          Starter E-Learning Courses
        </h4>
        <div className="space-y-3">
          <div
            onClick={() =>
              startNewCourse(COURSE_TEMPLATES.cybersecurity, `Before starter course · ${course.title}`)
            }
            className="p-3 rounded-lg border border-slate-700 bg-slate-800 hover:border-blue-500 cursor-pointer transition-colors"
          >
            <div className="text-xs font-bold text-slate-200 mb-1 flex items-center justify-between">
              <span>Cybersecurity Awareness</span>
              {course.id === 'COURSE_CYBER_2026' && <CheckCircle2 className="w-3.5 h-3.5 text-blue-400" />}
            </div>
            <p className="text-[11px] text-slate-400 line-clamp-2">
              4-slide interactive course covering phishing email detection, rules, and scored quiz.
            </p>
          </div>

          <div
            onClick={() =>
              startNewCourse(COURSE_TEMPLATES.workplace_safety, `Before starter course · ${course.title}`)
            }
            className="p-3 rounded-lg border border-slate-700 bg-slate-800 hover:border-blue-500 cursor-pointer transition-colors"
          >
            <div className="text-xs font-bold text-slate-200 mb-1 flex items-center justify-between">
              <span>Workplace Safety &amp; Ergonomics</span>
              {course.id === 'COURSE_SAFETY_101' && <CheckCircle2 className="w-3.5 h-3.5 text-blue-400" />}
            </div>
            <p className="text-[11px] text-slate-400 line-clamp-2">
              Postural ergonomics essentials with interactive monitor height quiz.
            </p>
          </div>
        </div>
        <p className="text-[10px] text-slate-500">
          Loading a starter replaces the open course — it is snapshotted to Version History first.
          {currentProjectId === null && ' Your current course is not in My Courses yet.'}
        </p>
      </div>
    </div>
  );
};
