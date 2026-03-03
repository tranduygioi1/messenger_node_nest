import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Req,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { MessengerService } from '../services/messenger.service';
import { AuthService } from '../../auth/auth.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';

@Controller('messenger')
@UseGuards(JwtAuthGuard)
export class MessengerController {
  constructor(
    private readonly messengerService: MessengerService,
    private readonly authService: AuthService,
  ) {}



  // ===== Danh sách chat =====
  @Get()
  async index(
    @Req() req: Request,
    @Query('selectedId') selectedId?: string,
    @Query('isGroup') isGroup?: string,
  ) {
    const user = (req as any).user;
  console.log("===== MESSENGER INDEX =====");
  console.log("User:", user?._id);
  console.log("selectedId:", selectedId);
  console.log("isGroup:", isGroup);
  console.log("===========================");
    const isGroupBoolean = isGroup === 'true';

    return this.messengerService.index({
      userId: user._id,
      selectedId,
      isGroup: isGroupBoolean,
    });
  }

  // ===== Tổng số cuộc trò chuyện chưa đọc =====
  @Get('unread-count')
  async getUnreadCount(@Req() req: Request) {
    const user = (req as any).user;
    return this.messengerService.getUnreadCount(user._id);
  }

  @Post('group')
    async createGroup(
    @Req() req,
    @Body() body: { name: string; members: string[] },
  ) {
    return this.messengerService.createGroup(
      req.user._id,
      body.name,
      body.members,
    );
  }

  // ===== Xoá chat riêng =====
  @Delete('user/:id')
  async deleteUser(
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    const user = (req as any).user;
    return this.messengerService.deleteUser(user._id, id);
  }

  // ===== Xoá chat nhóm =====
  @Delete('group/:id')
  async deleteGroup(
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    const user = (req as any).user;
    return this.messengerService.deleteGroup(user._id, id);
  }
}