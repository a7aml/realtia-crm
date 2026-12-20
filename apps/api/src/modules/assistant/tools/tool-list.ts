import type { Type } from '@nestjs/common';
import type { AiToolSpec } from '../../../common/ai/ai.service.js';
import type { AssistantTool } from './assistant-tool.js';
import { BookViewingTool } from './book-viewing.tool.js';
import { ChangeDealStageTool } from './change-deal-stage.tool.js';
import { CreateTaskTool } from './create-task.tool.js';
import { FindRecordsTool } from './find-records.tool.js';
import { GetMyDayTool } from './get-my-day.tool.js';
import { LogNoteTool } from './log-note.tool.js';

type ToolClass = Type<AssistantTool> & { readonly definition: AiToolSpec };

/**
 * The assistant's tools, in the order the model sees them. Adding one means
 * adding it here and in ai-assistant.md §2, then `npm run assistant:tools`.
 */
export const TOOL_CLASSES: readonly ToolClass[] = [
  GetMyDayTool,
  FindRecordsTool,
  BookViewingTool,
  CreateTaskTool,
  LogNoteTool,
  ChangeDealStageTool,
];

/** What the AI service is told about the tools; also the evals' tools.json. */
export const toolDefinitions = (): AiToolSpec[] =>
  TOOL_CLASSES.map((tool) => tool.definition);
