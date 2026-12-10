import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MAIL_SENDER } from './mail-sender.js';
import { MailService } from './mail.service.js';

@Module({
  imports: [ConfigModule],
  providers: [MailService, { provide: MAIL_SENDER, useExisting: MailService }],
  exports: [MAIL_SENDER],
})
export class MailModule {}
