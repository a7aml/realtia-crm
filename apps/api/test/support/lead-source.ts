import type { PrismaService } from '../../src/prisma/prisma.service.js';

/**
 * The "Other" lead source, created when missing. Every client needs a
 * source (lead-sources.md §3), so fixtures that create clients use it.
 */
export async function testLeadSourceId(prisma: PrismaService): Promise<string> {
  const found = await prisma.leadSource.findFirst({
    where: { name: 'Other' },
    select: { id: true },
  });
  if (found) return found.id;
  const created = await prisma.leadSource.create({
    data: { name: 'Other', isSystem: true },
    select: { id: true },
  });
  return created.id;
}
