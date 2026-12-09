import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, leaveInputSchema, updateLeaveSchema } from '@medconnect/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { parseBody } from '../../common/validation/parse-body';
import { DoctorLeavesService } from './doctor-leaves.service';

@ApiTags('Medici')
@Controller('doctors/me/leaves')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DOCTOR)
export class DoctorLeavesController {
  constructor(private readonly leavesService: DoctorLeavesService) {}

  @Get()
  @ApiOperation({ summary: 'Leave days of the logged in doctor' })
  list(@CurrentUser('id') userId: string) {
    return this.leavesService.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Add a leave (startDate and endDate as YYYY-MM-DD, both included)' })
  create(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.leavesService.create(userId, parseBody(leaveInputSchema, body));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Change a leave' })
  update(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: unknown) {
    return this.leavesService.update(userId, id, parseBody(updateLeaveSchema, body));
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a leave' })
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.leavesService.remove(userId, id);
  }
}
