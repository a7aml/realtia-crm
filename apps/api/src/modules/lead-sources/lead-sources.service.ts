import { Injectable } from '@nestjs/common';
import { LeadSourcesRepository } from './lead-sources.repository.js';
import type { LeadSourceRecord } from './lead-sources.types.js';

/** Where clients come from. Managing them is a later admin feature. */
@Injectable()
export class LeadSourcesService {
  constructor(private readonly sources: LeadSourcesRepository) {}

  /** All sources; pickers show active ones, filters show all (clients.md). */
  list(): Promise<LeadSourceRecord[]> {
    return this.sources.findAll();
  }

  /** New choices must be active; inactive ones stay on existing clients. */
  isSelectable(id: string): Promise<boolean> {
    return this.sources.isActive(id);
  }
}
