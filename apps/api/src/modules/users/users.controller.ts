import { BadRequestException, Controller, Get, Put, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { UserRole, medicalRecordSchema, updateProfileSchema } from '@medconnect/shared';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { parseBody } from '../../common/validation/parse-body';
import { MedicalRecordsService } from '../medical-records/medical-records.service';

@ApiTags('Utilizatori')
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly medicalRecords: MedicalRecordsService,
  ) {}

  @Get('profile')
  @ApiOperation({ summary: 'Vizualizare profil detaliat utilizator conectat' })
  async getProfile(@CurrentUser('id') userId: string) {
    return this.usersService.getProfile(userId);
  }

  @Put('profile')
  @ApiOperation({ summary: 'Editare date de contact (fără poză)' })
  async updateProfile(
    @CurrentUser('id') userId: string,
    @Body() body: unknown,
  ) {
    const result = updateProfileSchema.safeParse(body);
    if (!result.success) {
      throw new BadRequestException(result.error.issues[0].message);
    }
    return this.usersService.updateContactInfo(userId, result.data);
  }

  @Get('medical-record')
  @UseGuards(RolesGuard)
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Vizualizare dosar medical propriu (Pacient)' })
  async getMedicalRecord(@CurrentUser('id') userId: string) {
    return this.medicalRecords.getForViewer({ id: userId, role: UserRole.PATIENT }, userId);
  }

  @Put('medical-record')
  @UseGuards(RolesGuard)
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Actualizare dosar medical propriu (Pacient)' })
  async updateMedicalRecord(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.medicalRecords.updateOwn(userId, parseBody(medicalRecordSchema, body));
  }
}
