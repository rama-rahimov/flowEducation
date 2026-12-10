import { BadGatewayException, BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { MediaConfig } from './media.config.js';

export interface ImageSearchResult {
  provider: string;
  externalId: string;
  title: string;
  thumbnailUrl: string;
  previewUrl: string;
  width: number | null;
  height: number | null;
  author: string | null;
  authorUrl: string | null;
  license: string;
  licenseUrl: string | null;
  sourceUrl: string | null;
  attribution: string | null;
}

interface ImportCandidate extends ImageSearchResult {
  downloadUrl: string;
  fallbackUrl?: string;
}

const USER_AGENT = 'FlowEducation/1.0 (educational image search)';

/**
 * Search of openly licensed images through official provider APIs.
 *  - Openverse (WordPress): Creative Commons and public-domain images, no key needed.
 *  - Pexels: free-to-use photos under the Pexels License, needs PEXELS_API_KEY.
 * Results always carry author, license and the source page so they can be credited.
 */
@Injectable()
export class ImageSearchService {
  private readonly logger = new Logger(ImageSearchService.name);

  constructor(private readonly config: MediaConfig) {}

  providers() {
    const list: { id: string; label: string }[] = [];
    if (this.config.openverseEnabled) list.push({ id: 'openverse', label: 'Openverse (Creative Commons)' });
    if (this.config.pexelsApiKey) list.push({ id: 'pexels', label: 'Pexels' });
    return list;
  }

  async search(query: string, provider: string | undefined, page = 1) {
    const term = String(query ?? '').trim().slice(0, 200);
    if (!term) throw new BadRequestException('Enter a search query.');
    const available = this.providers();
    if (!available.length) throw new BadRequestException('Image search is not configured.');
    const chosen = available.find((item) => item.id === provider)?.id ?? available[0].id;
    const safePage = Math.min(Math.max(Number(page) || 1, 1), 20);
    const results = chosen === 'pexels' ? await this.searchPexels(term, safePage) : await this.searchOpenverse(term, safePage);
    return { provider: chosen, page: safePage, ...results };
  }

  /** Looks the image up again on the provider: the client never supplies the download URL. */
  async resolveForImport(provider: string, externalId: string): Promise<ImportCandidate> {
    const id = String(externalId ?? '').trim();
    if (!/^[A-Za-z0-9-]{1,80}$/.test(id)) throw new BadRequestException('Invalid image id.');
    if (provider === 'pexels' && this.config.pexelsApiKey) {
      const photo = await this.getJson(`https://api.pexels.com/v1/photos/${id}`, { Authorization: this.config.pexelsApiKey });
      return { ...this.mapPexels(photo), downloadUrl: photo.src?.large2x || photo.src?.large || photo.src?.original };
    }
    if (provider === 'openverse' && this.config.openverseEnabled) {
      const image = await this.getJson(`https://api.openverse.org/v1/images/${id}/`);
      return {
        ...this.mapOpenverse(image),
        downloadUrl: image.url,
        fallbackUrl: `https://api.openverse.org/v1/images/${id}/thumb/`,
      };
    }
    throw new BadRequestException('Unknown image provider.');
  }

  private async searchOpenverse(term: string, page: number) {
    const params = new URLSearchParams({
      q: term,
      page: String(page),
      page_size: '20',
      mature: 'false',
      license_type: 'commercial',
    });
    const data = await this.getJson(`https://api.openverse.org/v1/images/?${params}`);
    return {
      items: (data.results ?? []).map((item: any) => this.mapOpenverse(item)),
      hasMore: page < Number(data.page_count ?? 0),
    };
  }

  private mapOpenverse(item: any): ImageSearchResult {
    const license = item.license === 'cc0'
      ? 'CC0'
      : item.license === 'pdm'
        ? 'Public Domain Mark'
        : `CC ${String(item.license ?? '').toUpperCase()} ${item.license_version ?? ''}`.trim();
    return {
      provider: 'openverse',
      externalId: String(item.id),
      title: item.title || 'Untitled image',
      thumbnailUrl: item.thumbnail || `https://api.openverse.org/v1/images/${item.id}/thumb/`,
      previewUrl: item.thumbnail || item.url,
      width: item.width ?? null,
      height: item.height ?? null,
      author: item.creator ?? null,
      authorUrl: item.creator_url ?? null,
      license,
      licenseUrl: item.license_url ?? null,
      sourceUrl: item.foreign_landing_url ?? null,
      attribution: item.attribution ?? null,
    };
  }

  private async searchPexels(term: string, page: number) {
    const params = new URLSearchParams({ query: term, page: String(page), per_page: '20' });
    const data = await this.getJson(`https://api.pexels.com/v1/search?${params}`, { Authorization: this.config.pexelsApiKey });
    return {
      items: (data.photos ?? []).map((photo: any) => this.mapPexels(photo)),
      hasMore: Boolean(data.next_page),
    };
  }

  private mapPexels(photo: any): ImageSearchResult {
    return {
      provider: 'pexels',
      externalId: String(photo.id),
      title: photo.alt || 'Pexels photo',
      thumbnailUrl: photo.src?.medium ?? photo.src?.small,
      previewUrl: photo.src?.large ?? photo.src?.medium,
      width: photo.width ?? null,
      height: photo.height ?? null,
      author: photo.photographer ?? null,
      authorUrl: photo.photographer_url ?? null,
      license: 'Pexels License',
      licenseUrl: 'https://www.pexels.com/license/',
      sourceUrl: photo.url ?? null,
      attribution: photo.photographer ? `Photo by ${photo.photographer} on Pexels` : 'Photo from Pexels',
    };
  }

  private async getJson(url: string, headers: Record<string, string> = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers }, signal: controller.signal });
      if (response.status === 404) throw new NotFoundException('The image was not found at the source.');
      if (response.status === 429) throw new BadGatewayException('The image search service is busy. Try again in a minute.');
      if (!response.ok) throw new BadGatewayException(`The image search service returned an error (HTTP ${response.status}).`);
      return (await response.json()) as any;
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadGatewayException) throw error;
      this.logger.warn(`Image search request failed: ${(error as Error).message}`);
      throw new BadGatewayException('The image search service is not reachable.');
    } finally {
      clearTimeout(timer);
    }
  }
}
