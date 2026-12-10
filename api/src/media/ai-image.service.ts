import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { MediaConfig } from './media.config.js';

/** Never let an API key (or part of one) reach the logs. */
function redact(text: string) {
  return String(text ?? '').replace(/sk-[A-Za-z0-9_*\-]{4,}/g, 'sk-***');
}

export interface GeneratedImage {
  data: Buffer;
  revisedPrompt: string | null;
}

/**
 * AI image generation through the OpenAI Images API. The API key stays on the
 * server; the browser only sends the teacher's description.
 */
@Injectable()
export class AiImageService implements OnModuleInit {
  private readonly logger = new Logger(AiImageService.name);
  private readonly calls = new Map<string, number[]>();

  constructor(private readonly config: MediaConfig) {}

  onModuleInit() {
    // Tell the administrator at startup whether the key was picked up (the key
    // itself is never printed).
    if (this.enabled) {
      this.logger.log(`AI image generation is on (OpenAI model ${this.config.openaiImageModel}).`);
    } else {
      this.logger.log('AI image generation is off: OPENAI_API_KEY is not set in .env.');
    }
  }

  get enabled() {
    return Boolean(this.config.openaiApiKey);
  }

  private checkRateLimit(userId: string, count: number) {
    const hourAgo = Date.now() - 3600 * 1000;
    const recent = (this.calls.get(userId) ?? []).filter((time) => time > hourAgo);
    if (recent.length + count > this.config.aiHourlyLimit) {
      throw new HttpException('Too many images generated in the last hour. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    this.calls.set(userId, [...recent, ...Array(count).fill(Date.now())]);
  }

  async generate(userId: string, prompt: string, count: number, size: string): Promise<GeneratedImage[]> {
    if (!this.enabled) throw new ServiceUnavailableException('AI image generation is not configured (OPENAI_API_KEY).');
    const text = String(prompt ?? '').trim();
    if (text.length < 3) throw new BadRequestException('Describe the image in a few words.');
    if (text.length > 1000) throw new BadRequestException('The description is too long (max 1000 characters).');
    const n = Math.min(Math.max(Math.floor(Number(count) || 1), 1), 4);
    const allowedSizes = ['1024x1024', '1536x1024', '1024x1536'];
    const chosenSize = allowedSizes.includes(size) ? size : '1024x1024';
    this.checkRateLimit(userId, n);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 180_000);
    try {
      const response = await fetch(`${this.config.openaiBaseUrl}/images/generations`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.openaiApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ model: this.config.openaiImageModel, prompt: text, n, size: chosenSize }),
        signal: controller.signal,
      });
      const body = (await response.json().catch(() => ({}))) as any;
      if (!response.ok) {
        const message = redact(body?.error?.message ?? `HTTP ${response.status}`);
        const code = String(body?.error?.code ?? body?.error?.type ?? '');
        const model = this.config.openaiImageModel;
        this.logger.warn(`OpenAI image generation failed (HTTP ${response.status}${code ? `, ${code}` : ''}): ${message}`);
        if (response.status === 401) {
          throw new ServiceUnavailableException(
            'The AI service rejected the server key. The administrator needs to check OPENAI_API_KEY.',
          );
        }
        if (response.status === 403) {
          throw new ServiceUnavailableException(
            `The AI account is not allowed to use ${model} yet. The administrator may need to verify the organization in the OpenAI dashboard.`,
          );
        }
        if (response.status === 404 || code === 'model_not_found') {
          throw new ServiceUnavailableException(
            `The AI model "${model}" is not available. The administrator needs to set OPENAI_IMAGE_MODEL to a current image model.`,
          );
        }
        if (response.status === 429 && /insufficient_quota|billing/i.test(`${code} ${message}`)) {
          throw new ServiceUnavailableException(
            'The AI account has no credits left. The administrator needs to add credits in OpenAI billing.',
          );
        }
        if (response.status === 400) {
          throw new BadRequestException(
            body?.error?.code === 'moderation_blocked' || /safety|moderation/i.test(message)
              ? 'This description was rejected by the AI safety system. Try a different description.'
              : `The AI service could not create this image: ${message}`,
          );
        }
        if (response.status === 429) throw new HttpException('The AI service is busy or the quota is used up. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
        throw new BadGatewayException('The AI service returned an error. Try again later.');
      }

      const images: GeneratedImage[] = [];
      for (const item of body.data ?? []) {
        if (item.b64_json) {
          images.push({ data: Buffer.from(item.b64_json, 'base64'), revisedPrompt: item.revised_prompt ?? null });
        } else if (item.url) {
          const file = await fetch(item.url);
          if (file.ok) images.push({ data: Buffer.from(await file.arrayBuffer()), revisedPrompt: item.revised_prompt ?? null });
        }
      }
      if (!images.length) throw new BadGatewayException('The AI service returned no images.');
      return images;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.warn(`OpenAI request failed: ${redact((error as Error).message)}`);
      throw new BadGatewayException('The AI service is not reachable. Try again later.');
    } finally {
      clearTimeout(timer);
    }
  }
}
