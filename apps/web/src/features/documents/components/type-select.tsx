"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DOCUMENT_TYPE_LABELS, type DocumentType } from "../types";

const ITEMS = Object.entries(DOCUMENT_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

/** The document type, for the upload and edit forms. */
export function TypeSelect({
  id,
  value,
  onChange,
  invalid = false,
}: {
  id: string;
  value: DocumentType | null;
  onChange: (type: DocumentType) => void;
  invalid?: boolean;
}) {
  return (
    <Select
      items={ITEMS}
      value={value}
      onValueChange={(next) => onChange(next as DocumentType)}
    >
      <SelectTrigger id={id} className="w-full" aria-invalid={invalid}>
        <SelectValue placeholder="Choose a type" />
      </SelectTrigger>
      <SelectContent>
        {ITEMS.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
