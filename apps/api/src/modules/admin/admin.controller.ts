import { Controller, Get, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole, DoctorApprovalStatus } from '@medconnect/shared';
import { z } from 'zod';
import { parseBody } from '../../common/validation/parse-body';

@ApiTags('Admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('doctors')
  @ApiOperation({ summary: 'Lista medicilor cu toate stările de aprobare' })
  getDoctors() {
    return this.adminService.getDoctors();
  }

  @Get('pending-doctors')
  @ApiOperation({ summary: 'Listă medici în așteptare pentru aprobare' })
  async getPendingDoctors() {
    return this.adminService.getPendingDoctors();
  }

  @Patch('doctors/:id/status')
  @ApiOperation({ summary: 'Aprobare sau suspendare cont de medic' })
  async updateDoctorStatus(
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const { status } = parseBody(z.object({ status: z.nativeEnum(DoctorApprovalStatus) }).strict(), body);
    return this.adminService.updateDoctorStatus(id, status);
  }

  @Get('dashboard/stats')
  @ApiOperation({ summary: 'Indicatori cheie de performanță pentru panoul admin' })
  async getDashboardStats() {
    return this.adminService.getDashboardStats();
  }
}
