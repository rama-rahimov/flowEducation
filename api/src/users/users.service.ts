import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../database/entities/user.entity.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  findByEmail(email: string) {
    return this.users.findOne({ where: { email } });
  }

  findById(id: string) {
    return this.users.findOne({ where: { id } });
  }

  async getByIdOrFail(id: string) {
    const user = await this.findById(id);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  create(data: Partial<User>) {
    return this.users.save(this.users.create(data));
  }

  update(user: User) {
    return this.users.save(user);
  }

  /** firstLoginAt is set once, lastLoginAt on every successful sign-in. */
  async recordLogin(userId: string, at: Date) {
    await this.users
      .createQueryBuilder()
      .update(User)
      .set({ firstLoginAt: () => 'COALESCE("firstLoginAt", :at)', lastLoginAt: at })
      .where('id = :userId', { userId })
      .setParameter('at', at)
      .execute();
  }
}
