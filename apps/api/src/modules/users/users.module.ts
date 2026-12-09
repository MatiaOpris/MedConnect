import { Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';
import { MedicalRecordsModule } from '../medical-records/medical-records.module';

@Module({
  imports: [MedicalRecordsModule],
  controllers: [UsersController, AccountController],
  providers: [UsersService, AccountService],
  exports: [UsersService],
})
export class UsersModule {}
