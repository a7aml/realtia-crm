import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { AccessService } from '../access/access.service.js';
import type { SearchResultDto } from './dto/search.dto.js';
import { SearchRepository, searchTerm } from './search.repository.js';

/**
 * Global search (docs/business/global-search.md): clients, owners,
 * properties and deals the user could open from their lists. Nothing is
 * stored or audited (§4).
 */
@Injectable()
export class SearchService {
  constructor(
    private readonly search: SearchRepository,
    private readonly access: AccessService,
  ) {}

  async find(user: AuthUser, query: string): Promise<SearchResultDto> {
    const scope = await this.access.scopeFor(user);
    const term = searchTerm(query);
    const isAdmin = scope.kind === 'agency';
    const mine = scope.kind === 'agent' ? scope.agentProfileId : null;
    const [clients, owners, properties, deals] = await Promise.all([
      this.search.clients(term, scope),
      this.search.owners(term, scope),
      this.search.properties(term, scope),
      this.search.deals(term, scope),
    ]);
    return {
      clients: {
        total: clients.total,
        items: clients.rows.map((row) => ({
          ...row,
          agentName: isAdmin ? row.agentName : null,
        })),
      },
      owners: {
        total: owners.total,
        items: owners.rows.map((row) => ({
          ...row,
          agentName: isAdmin ? row.agentName : null,
        })),
      },
      properties: {
        total: properties.total,
        items: properties.rows.map((row) => ({
          id: row.id,
          title: row.title,
          status: row.status,
          listingType: row.listingType,
          price: { amount: row.price, currency: row.currency },
          shared: mine !== null && row.agentProfileId !== mine,
        })),
      },
      deals: { total: deals.total, items: deals.rows },
    };
  }
}
