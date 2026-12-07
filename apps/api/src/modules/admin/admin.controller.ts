import { BadRequestException, Controller, Get, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '@medconnect/shared';
import { updateDoctorStatusSchema } from './admin.schema';

@ApiTags('Admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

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
    const result = updateDoctorStatusSchema.safeParse(body);
    if (!result.success) {
      throw new BadRequestException(result.error.issues.map((issue) => issue.message));
    }
    return this.adminService.updateDoctorStatus(id, result.data.status);
  }

  @Get('dashboard/stats')
  @ApiOperation({ summary: 'Indicatori cheie de performanță pentru panoul admin' })
  async getDashboardStats() {
    return this.adminService.getDashboardStats();
  }
}
