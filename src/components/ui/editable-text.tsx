"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";

interface EditableTextProps {
  value: string;
  onSave: (value: string) => void;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
  multiline?: boolean;
  type?: "text" | "number";
  min?: number;
  step?: number;
  disabled?: boolean;
}

export function EditableText({
  value,
  onSave,
  className,
  inputClassName,
  placeholder,
  multiline = false,
  type = "text",
  min,
  step,
  disabled,
}: EditableTextProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  useEffect(() => {
    setEditValue(value);
  }, [value]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const save = useCallback(() => {
    const trimmed = editValue.trim();
    if (trimmed !== value && (type === "number" || trimmed.length > 0)) {
      onSave(type === "number" ? editValue : trimmed);
    } else {
      setEditValue(value);
    }
    setIsEditing(false);
  }, [editValue, value, onSave, type]);

  const cancel = useCallback(() => {
    setEditValue(value);
    setIsEditing(false);
  }, [value]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !multiline) {
      e.preventDefault();
      save();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    }
  }

  if (disabled) {
    return <span className={className}>{value || placeholder}</span>;
  }

  if (isEditing) {
    const sharedProps = {
      value: editValue,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setEditValue(e.target.value),
      onBlur: save,
      onKeyDown: handleKeyDown,
      className: cn(
        "bg-transparent border border-border rounded px-1.5 py-0.5 outline-none focus:border-ring focus:ring-1 focus:ring-ring/50 w-full",
        inputClassName
      ),
      placeholder,
    };

    if (multiline) {
      return (
        <textarea
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          rows={2}
          {...sharedProps}
        />
      );
    }

    return (
      <input
        ref={inputRef as React.RefObject<HTMLInputElement>}
        type={type}
        min={min}
        step={step}
        {...sharedProps}
      />
    );
  }

  return (
    <span
      className={cn(
        "cursor-pointer rounded px-1 -mx-1 hover:bg-accent/80 transition-colors",
        !value && "text-muted-foreground italic",
        className
      )}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsEditing(true);
      }}
      title="Click to edit"
    >
      {value || placeholder || "Click to edit"}
    </span>
  );
}
