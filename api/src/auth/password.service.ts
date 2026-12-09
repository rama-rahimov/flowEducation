import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes, createHash } from 'crypto';

const SALT_ROUNDS = 10;

@Injectable()
export class PasswordService {
  hash(plain: string) {
    return bcrypt.hash(plain, SALT_ROUNDS);
  }

  compare(plain: string, hash: string) {
    return bcrypt.compare(plain, hash);
  }

  generate() {
    return `FlowEdu-${randomBytes(12).toString('base64url')}`;
  }

  tokenHash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
