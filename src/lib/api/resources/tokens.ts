import { KeygenClient } from '../client';
import { KeygenListResponse, PaginationOptions, Token } from '../../types/keygen';

export class TokenResource {
  constructor(private client: KeygenClient) {}

  /**
   * List the account's tokens
   */
  async list(options: PaginationOptions = {}): Promise<KeygenListResponse<Token>> {
    return this.client.request<Token[]>('tokens', {
      params: this.client.buildPaginationParams(options),
    });
  }

  /**
   * Revoke a token: anything still using it gets 401 from then on
   */
  async revoke(id: string): Promise<void> {
    await this.client.request(`tokens/${id}`, { method: 'DELETE' });
  }
}
