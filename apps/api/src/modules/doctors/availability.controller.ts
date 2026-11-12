import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { availabilityQuerySchema } from '@medconnect/shared';
import { parseBody } from '../../common/validation/parse-body';
import { AvailabilityService } from './availability.service';

@ApiTags('Medici')
@Controller('doctors/:id/availability')
export class AvailabilityController {
  constructor(private readonly availabilityService: AvailabilityService) {}

  // Public on purpose, like the doctor search: a patient looks at the calendar before logging in
  @Get()
  @ApiOperation({ summary: 'Free and busy slots of a doctor (query: from, to, type)' })
  get(@Param('id') id: string, @Query() query: unknown) {
    return this.availabilityService.getAvailability(id, parseBody(availabilityQuerySchema, query));
  }
}
