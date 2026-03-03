import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import * as jwt from 'jsonwebtoken';
import * as cookie from 'cookie';
import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Message } from '../schemas/message.schema';
import { Group } from '../schemas/group.schema';

const SECRET_KEY = 'My_VNPT';

@WebSocketGateway({
  cors: {
    origin: 'http://localhost:3000',
    credentials: true,
  },
})
export class MessengerGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  constructor(
    @InjectModel(Message.name) private messageModel: Model<Message>,
    @InjectModel(Group.name) private groupModel: Model<Group>,
  ) {}

  /* ================= AUTH ================= */

  async handleConnection(socket: Socket) {
    try {
      const cookies = cookie.parse(socket.handshake.headers.cookie || '');
      const token = cookies.token;
      if (!token) return socket.disconnect();

      const decoded: any = jwt.verify(token, SECRET_KEY);
      socket.data.userId = decoded.id;

      socket.join(decoded.id.toString());

      console.log('🟢 Connected:', decoded.id);
    } catch (err) {
      socket.disconnect();
    }
  }

  handleDisconnect(socket: Socket) {
    console.log('🔴 Disconnected:', socket.data.userId);
  }

  /* ================= 1–1 MESSAGE ================= */

  @SubscribeMessage('gui_tin_nhan')
  async handlePrivateMessage(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: any,
  ) {
    const { nguoiNhan, noiDung } = body;
    const userId = socket.data.userId;

    if (!nguoiNhan || !noiDung) return;

    const msg = await this.messageModel.create({
      nguoiGui: new Types.ObjectId(userId),
      nguoiNhan: new Types.ObjectId(nguoiNhan),
      noiDung,
      daDoc: false,
    });

    const payload = {
      nguoiGuiId: userId.toString(),
      nguoiNhanId: nguoiNhan.toString(),
      noiDung,
      thoiGian: msg.createdAt,
    };

    // gửi cho mình
    socket.emit('nhan_tin_nhan', payload);

    // gửi cho người nhận
    this.server.to(nguoiNhan.toString()).emit('nhan_tin_nhan', payload);

    // báo unread
    this.server.to(nguoiNhan.toString()).emit('unread_message', {
      type: 'private',
      from: userId.toString(),
    });
  }

  /* ================= GROUP MESSAGE ================= */

  @SubscribeMessage('gui_tin_nhan_group')
  async handleGroupMessage(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: any,
  ) {
    const { groupId, noiDung } = body;
    const userId = socket.data.userId;

    if (!groupId || !noiDung) return;

    const group = await this.groupModel.findById(groupId);
    if (!group) return;

    const msg = await this.messageModel.create({
      nguoiGui: new Types.ObjectId(userId),
      roomId: new Types.ObjectId(groupId),
      noiDung,
      isGroup: true,
    });

    // emit vào room group
    this.server.to(groupId).emit('nhan_tin_nhan_group', {
      groupId,
      nguoiGuiId: userId.toString(),
      noiDung,
      thoiGian: msg.createdAt,
    });

    // cập nhật unreadBy không trùng
    group.members.forEach((memberId: any) => {
      if (
        memberId.toString() !== userId &&
        !group.unreadBy.some(
          (id: any) => id.toString() === memberId.toString(),
        )
      ) {
        group.unreadBy.push(memberId);
      }
    });

    await group.save();

    // emit unread cho từng member
    group.members.forEach((memberId: any) => {
      if (memberId.toString() !== userId) {
        this.server.to(memberId.toString()).emit('unread_message', {
          type: 'group',
          groupId,
        });
      }
    });
  }

  /* ================= JOIN GROUP ================= */

  @SubscribeMessage('join_group')
  async joinGroup(
    @ConnectedSocket() socket: Socket,
    @MessageBody() groupId: string,
  ) {
    socket.join(groupId);

    await this.groupModel.findByIdAndUpdate(groupId, {
      $pull: { unreadBy: new Types.ObjectId(socket.data.userId) },
    });
  }

  /* ================= LOAD HISTORY 1–1 ================= */

  @SubscribeMessage('load_history')
  async loadHistory(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: any,
  ) {
    const { nguoiNhan } = body;
    const userId = socket.data.userId;

    if (!nguoiNhan) return;

    // cập nhật đã đọc
    await this.messageModel.updateMany(
      {
        nguoiGui: new Types.ObjectId(nguoiNhan),
        nguoiNhan: new Types.ObjectId(userId),
        daDoc: false,
      },
      { daDoc: true },
    );

    const messages = await this.messageModel
      .find({
        $or: [
          {
            nguoiGui: new Types.ObjectId(userId),
            nguoiNhan: new Types.ObjectId(nguoiNhan),
          },
          {
            nguoiGui: new Types.ObjectId(nguoiNhan),
            nguoiNhan: new Types.ObjectId(userId),
          },
        ],
      })
      .sort({ createdAt: 1 });

    socket.emit(
      'chat_history',
      messages.map((m) => ({
        nguoiGuiId: m.nguoiGui.toString(),
        noiDung: m.noiDung,
        thoiGian: m.createdAt,
      })),
    );
  }

  /* ================= LOAD HISTORY GROUP ================= */

  @SubscribeMessage('load_history_group')
  async loadHistoryGroup(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: any,
  ) {
    const { groupId } = body;
    const userId = socket.data.userId;

    if (!groupId) return;

    // remove unread
    await this.groupModel.findByIdAndUpdate(groupId, {
      $pull: { unreadBy: new Types.ObjectId(userId) },
    });

    const messages = await this.messageModel
      .find({
        roomId: new Types.ObjectId(groupId),
        isGroup: true,
      })
      .populate('nguoiGui', 'name')
      .sort({ createdAt: 1 });

    socket.emit(
      'chat_history_group',
      messages.map((m: any) => ({
        groupId,
        nguoiGuiId: m.nguoiGui._id.toString(),
        nguoiGuiName: m.nguoiGui.name,
        noiDung: m.noiDung,
        thoiGian: m.createdAt,
      })),
    );
  }
}