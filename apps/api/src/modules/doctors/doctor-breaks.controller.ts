import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, breakInputSchema, updateBreakSchema } from '@medconnect/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { parseBody } from '../../common/validation/parse-body';
import { DoctorBreaksService } from './doctor-breaks.service';

@ApiTags('Medici')
@Controller('doctors/me/breaks')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DOCTOR)
export class DoctorBreaksController {
  constructor(private readonly breaksService: DoctorBreaksService) {}

  @Get()
  @ApiOperation({ summary: 'Daily breaks of the logged in doctor' })
  list(@CurrentUser('id') userId: string) {
    return this.breaksService.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Add a break (weekday, start and end, local time)' })
  create(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.breaksService.create(userId, parseBody(breakInputSchema, body));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Change a break' })
  update(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: unknown) {
    return this.breaksService.update(userId, id, parseBody(updateBreakSchema, body));
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a break' })
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.breaksService.remove(userId, id);
  }
}
