import { Controller, Get, Patch, Delete, Param, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { listReviewsSchema } from './admin.schema';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { parseBody } from '../../common/validation/parse-body';
import { UserRole, updateDoctorStatusSchema } from '@medconnect/shared';

@ApiTags('Admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('pending-doctors')
  @ApiOperation({ summary: 'Doctors that wait for approval (admin only)' })
  async getPendingDoctors() {
    return this.adminService.getPendingDoctors();
  }

  @Patch('doctors/:id/status')
  @ApiOperation({ summary: 'Approve or suspend a doctor account (body: { status: APPROVED | SUSPENDED })' })
  async updateDoctorStatus(@Param('id') id: string, @Body() body: unknown) {
    const { status } = parseBody(updateDoctorStatusSchema, body);
    return this.adminService.updateDoctorStatus(id, status);
  }

  @Get('dashboard/stats')
  @ApiOperation({ summary: 'Counters for the admin dashboard' })
  async getDashboardStats() {
    return this.adminService.getDashboardStats();
  }

  @Get('reviews')
  @ApiOperation({ summary: 'All reviews, newest first (query: page, limit up to 50)' })
  async listReviews(@Query() query: unknown) {
    const { page, limit } = parseBody(listReviewsSchema, query);
    return this.adminService.listReviews(page, limit);
  }

  @Delete('reviews/:id')
  @ApiOperation({ summary: 'Delete a review (admin moderation)' })
  async deleteReview(@Param('id') id: string) {
    return this.adminService.deleteReview(id);
  }
}
