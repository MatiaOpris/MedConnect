import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, updateWeeklyScheduleSchema } from '@medconnect/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { parseBody } from '../../common/validation/parse-body';
import { WeeklyScheduleService } from './weekly-schedule.service';

@ApiTags('Medici')
@Controller('doctors/me/weekly-schedule')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DOCTOR)
export class WeeklyScheduleController {
  constructor(private readonly weeklyScheduleService: WeeklyScheduleService) {}

  @Get()
  @ApiOperation({ summary: 'Programul săptămânal al medicului autentificat (luni → duminică)' })
  get(@CurrentUser('id') userId: string) {
    return this.weeklyScheduleService.get(userId);
  }

  @Put()
  @ApiOperation({ summary: 'Înlocuiește integral programul săptămânal (ore locale Europe/Bucharest)' })
  replace(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.weeklyScheduleService.replace(userId, parseBody(updateWeeklyScheduleSchema, body));
  }
}
