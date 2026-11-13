import { Body, Controller, ForbiddenException, Param, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { APPOINTMENT_ROOM_PREFIX, CreateVideoRoomResponse, createVideoRoomResponseSchema, createVideoTokenResponseSchema } from '@medconnect/shared';
import { CreateVideoTokenDto } from './dto/create-video-token.dto';
import { VideoService } from './video.service';

@ApiTags('Video')
@Controller('video')
export class VideoController {
  constructor(private readonly videoService: VideoService) {}

  // TODO(auth): protect with JwtAuthGuard and derive userName/role from the authenticated user; bind room to appointmentId
  @Post('rooms')
  @ApiOperation({ summary: 'Creează o cameră privată pentru apel video' })
  @ApiResponse({ status: 201, description: 'Camera a fost creată.' })
  async createRoom(): Promise<CreateVideoRoomResponse> {
    const response = await this.videoService.createRoom();
    return createVideoRoomResponseSchema.parse(response);
  }

  // TODO(auth): protect with JwtAuthGuard and derive userName/role from the authenticated user; bind room to appointmentId
  @Post('rooms/:roomName/token')
  @ApiOperation({ summary: 'Emite un token de participare la apel' })
  @ApiBody({ schema: { example: { userName: 'Ana Popescu' } } })
  @ApiResponse({ status: 201, description: 'Tokenul de participare a fost emis.' })
  async createToken(@Param('roomName') roomName: string, @Body() body: unknown) {
    if (roomName.toLowerCase().startsWith(APPOINTMENT_ROOM_PREFIX)) {
      throw new ForbiddenException('Intră în camera video din programarea ta.');
    }
    const { userName } = CreateVideoTokenDto.parse(body);
    return createVideoTokenResponseSchema.parse(await this.videoService.createJoinToken(roomName, userName));
  }
}
