"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Plus, Trash2, Pencil, X, Eye, Code, Pin, ChevronDown, ChevronUp } from "lucide-react";
import { createNote, updateNote, deleteNote, toggleNotePin } from "@/actions/note";
import { format } from "date-fns";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Note } from "@/generated/prisma/client";

const INITIAL_DISPLAY_COUNT = 5;

interface NotesSectionProps {
  notes: Note[];
  curriculumId: number;
  phaseId: number;
}

export function NotesSection({ notes, curriculumId, phaseId }: NotesSectionProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [newContent, setNewContent] = useState("");
  const [previewMode, setPreviewMode] = useState(false);
  const [showAll, setShowAll] = useState(false);

  function handleCreate(formData: FormData) {
    formData.set("content", newContent);
    startTransition(async () => {
      try {
        await createNote(phaseId, curriculumId, formData);
        toast.success("Note added");
        setIsAdding(false);
        setNewContent("");
        setPreviewMode(false);
      } catch {
        toast.error("Failed to add note");
      }
    });
  }

  function handleUpdate(noteId: number) {
    const formData = new FormData();
    formData.set("content", editContent);
    startTransition(async () => {
      try {
        await updateNote(noteId, phaseId, curriculumId, formData);
        toast.success("Note updated");
        setEditingId(null);
        setEditContent("");
      } catch {
        toast.error("Failed to update note");
      }
    });
  }

  function handleDelete(noteId: number) {
    startTransition(async () => {
      await deleteNote(noteId, phaseId, curriculumId);
      toast.success("Note deleted");
    });
  }

  function handleTogglePin(noteId: number) {
    startTransition(async () => {
      await toggleNotePin(noteId, phaseId, curriculumId);
      toast.success("Pin toggled");
    });
  }

  function startEditing(note: Note) {
    setEditingId(note.id);
    setEditContent(note.content);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-mono text-lg font-semibold">Notes</h2>
        {!isAdding && (
          <Button variant="ghost" size="sm" onClick={() => setIsAdding(true)}>
            <Plus className="mr-1 h-3 w-3" /> Add Note
          </Button>
        )}
      </div>

      {isAdding && (
        <Card className="p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">New Note</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={() => setPreviewMode(!previewMode)}
                title={previewMode ? "Edit" : "Preview"}
              >
                {previewMode ? <Code className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              </Button>
            </div>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setIsAdding(false); setNewContent(""); setPreviewMode(false); }}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          {previewMode ? (
            <div className="prose prose-sm prose-invert max-w-none mb-3 min-h-[80px] rounded-md border border-border p-3">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{newContent || "*Nothing to preview*"}</ReactMarkdown>
            </div>
          ) : (
            <Textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Write your notes here... (Markdown supported)"
              rows={4}
              className="mb-3"
            />
          )}

          <form action={handleCreate}>
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="ghost" size="sm" onClick={() => { setIsAdding(false); setNewContent(""); setPreviewMode(false); }}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isPending || !newContent.trim()}>
                {isPending ? "Saving..." : "Save Note"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {notes.length === 0 && !isAdding ? (
        <p className="text-sm text-muted-foreground">No notes yet.</p>
      ) : (() => {
        const pinnedNotes = notes.filter(n => n.pinned);
        const unpinnedNotes = notes.filter(n => !n.pinned);
        const visibleUnpinned = showAll ? unpinnedNotes : unpinnedNotes.slice(0, Math.max(0, INITIAL_DISPLAY_COUNT - pinnedNotes.length));
        const displayedNotes = [...pinnedNotes, ...visibleUnpinned];
        const hiddenCount = notes.length - displayedNotes.length;

        return (
          <div className="space-y-3">
            {displayedNotes.map((note) => (
              <Card key={note.id} className={`p-4 group ${note.pinned ? "border-primary/30 bg-primary/5" : ""}`}>
                {editingId === note.id ? (
                  <div>
                    <Textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      rows={4}
                      className="mb-3"
                    />
                    <div className="flex gap-2 justify-end">
                      <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>Cancel</Button>
                      <Button size="sm" onClick={() => handleUpdate(note.id)} disabled={isPending}>
                        {isPending ? "Saving..." : "Update"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="prose prose-sm prose-invert max-w-none mb-2 overflow-x-auto">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{note.content}</ReactMarkdown>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(note.createdAt), "MMM d, yyyy 'at' h:mm a")}
                        {note.updatedAt > note.createdAt && " (edited)"}
                      </span>
                      <div className="flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <Button variant="ghost" size="icon" className={`h-6 w-6 ${note.pinned ? "opacity-100 text-primary" : ""}`} onClick={() => handleTogglePin(note.id)} title={note.pinned ? "Unpin" : "Pin"}>
                          <Pin className="h-3 w-3" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => startEditing(note)}>
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleDelete(note.id)}>
                          <Trash2 className="h-3 w-3 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            ))}
            {hiddenCount > 0 || showAll ? (
              <Button
                variant="ghost"
                size="sm"
                className="w-full text-muted-foreground hover:text-foreground"
                onClick={() => setShowAll(!showAll)}
              >
                {showAll ? (
                  <>
                    <ChevronUp className="mr-1 h-3 w-3" />
                    Show less
                  </>
                ) : (
                  <>
                    <ChevronDown className="mr-1 h-3 w-3" />
                    View all {notes.length} notes
                  </>
                )}
              </Button>
            ) : null}
          </div>
        );
      })()}
    </div>
  );
}
