import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Message } from '../schemas/message.schema';
import { User } from '../schemas/user.schema';
import { Group } from '../schemas/group.schema';

@Injectable()
export class MessengerService {
  constructor(
    @InjectModel(Message.name) private messageModel: Model<Message>,
    @InjectModel(User.name) private userModel: Model<User>,
    @InjectModel(Group.name) private groupModel: Model<Group>,
  ) {}
  
  /* =====================================================
     MAIN INDEX (LOAD CHAT LIST + MESSAGES)
  ===================================================== */

  async index({
    userId,
    selectedId,
    isGroup,
  }: {
    userId: string;
    selectedId?: string;
    isGroup?: boolean;
  }) {
    const userObjectId = new Types.ObjectId(userId);
    /* =====================================================
       PRIVATE CHAT LIST
    ===================================================== */

    const conversations = await this.messageModel.aggregate([
      {
        $match: {
  $and: [
    { isGroup: { $ne: true } },
    {
      $or: [
        { nguoiGui: userObjectId },
        { nguoiNhan: userObjectId },
      ],
    },
    {
      $or: [
        { deletedBy: { $exists: false } },
        { deletedBy: { $ne: userObjectId } },
      ],
    },
  ],
}
      },
      {
        $project: {
          otherUser: {
            $cond: [
              { $eq: ['$nguoiGui', userObjectId] },
              '$nguoiNhan',
              '$nguoiGui',
            ],
          },
          noiDung: 1,
          createdAt: 1,
          isUnread: {
            $cond: [
              {
                $and: [
                  { $eq: ['$nguoiNhan', userObjectId] },
                  { $eq: ['$daDoc', false] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$otherUser',
          lastMessage: { $first: '$noiDung' },
          lastTime: { $first: '$createdAt' },
          hasUnread: { $max: '$isUnread' },
        },
      },
      { $sort: { lastTime: -1 } },
    ]);

    const users = await this.userModel.find({
      _id: { $in: conversations.map((c) => c._id) },
    });

    const userMap: Record<string, any> = {};
    users.forEach((u) => {
      userMap[u._id.toString()] = u;
    });

    const privateChats = conversations.map((c) => ({
      _id: c._id.toString(),
      name: userMap[c._id.toString()]?.name || 'Unknown',
      avatar: userMap[c._id.toString()]?.avatar || null,
      lastMessage: c.lastMessage || '',
      hasUnread: c.hasUnread === 1,
      isGroup: false,
      lastTime: c.lastTime,
    }));

    /* =====================================================
       GROUP CHAT LIST
    ===================================================== */

    const groups = await this.groupModel.find({
      members: userObjectId,
      $or: [
        { deletedBy: { $exists: false } },
        { deletedBy: { $ne: userObjectId } },
      ],
    });

    const groupChats = groups.map((g) => ({
      _id: g._id.toString(),
      name: g.name,
      avatar: g.avatar,
      lastMessage: 'Nhóm chat',
      hasUnread:
        g.unreadBy?.some(
          (u) => u.toString() === userObjectId.toString(),
        ) || false,
      isGroup: true,
      lastTime: g.updatedAt,
    }));

    const chatList = [...groupChats, ...privateChats].sort(
      (a, b) =>
        new Date(b.lastTime).getTime() -
        new Date(a.lastTime).getTime(),
    );

    /* =====================================================
       LOAD MESSAGES IF SELECTED
    ===================================================== */

    let messages: any[] = [];
    let selectedChat: any = null;

    if (selectedId) {
      const selectedObjectId = new Types.ObjectId(selectedId);

      if (isGroup) {
        messages = await this.messageModel
          .find({
            roomId: selectedObjectId,
            isGroup: true,
            $or: [
              { deletedBy: { $exists: false } },
              { deletedBy: { $ne: userObjectId } },
            ],
          })
          .sort({ createdAt: 1 });

        selectedChat = await this.groupModel
          .findById(selectedId)
          .select('name avatar');
      } else {
        // Mark as read
        await this.messageModel.updateMany(
          {
            nguoiGui: selectedObjectId,
            nguoiNhan: userObjectId,
            daDoc: false,
          },
          { $set: { daDoc: true } },
        );

        messages = await this.messageModel
          .find({
            $and: [
              { isGroup: { $ne: true } },
              {
                $or: [
                {
                  nguoiGui: userObjectId,
                  nguoiNhan: selectedObjectId,
                },
                {
                  nguoiGui: selectedObjectId,
                  nguoiNhan: userObjectId,
                },
              ],
            },
            {
                $or: [
                  { deletedBy: { $exists: false } },
                  { deletedBy: { $ne: userObjectId } },
                ],
              },
            ],

          })
          .sort({ createdAt: 1 });

        selectedChat = await this.userModel
          .findById(selectedId)
          .select('name avatar');
      }
    }
    const user = await this.userModel.findById(userId).lean();

      if (!user?.friends?.length) return [];

      const friends = await this.userModel.find({
        _id: { $in: user.friends }
      }).select('name').lean();

    return {
      chatList,
      messages: messages.map((m) => ({
        _id: m._id.toString(),
        noiDung: m.noiDung,
        nguoiGui: m.nguoiGui.toString(),
        createdAt: m.createdAt,
      })),
      selectedChat,
      selectedId: selectedId || null,
      isGroup: !!isGroup,
      userId,
      friends
    };
  }

  /* =====================================================
     UNREAD COUNT
  ===================================================== */

  async getUnreadCount(userId: string) {
    const userObjectId = new Types.ObjectId(userId);

    const privateSenders = await this.messageModel.distinct(
      'nguoiGui',
      {
        nguoiNhan: userObjectId,
        daDoc: false,
        isGroup: { $ne: true },
      },
    );

    const groupCount = await this.groupModel.countDocuments({
      unreadBy: userObjectId,
    });

    return {
      count: privateSenders.length + groupCount,
    };
  }

  /* =====================================================
     DELETE PRIVATE CHAT
  ===================================================== */

  async deleteUser(myId: string, otherId: string) {
    const myObjectId = new Types.ObjectId(myId);
    const otherObjectId = new Types.ObjectId(otherId);

    await this.messageModel.updateMany(
      {
        $or: [
          { nguoiGui: myObjectId, nguoiNhan: otherObjectId },
          { nguoiGui: otherObjectId, nguoiNhan: myObjectId },
        ],
      },
      {
        $addToSet: { deletedBy: myObjectId },
      },
    );

    return { success: true };
  }

  async createGroup(
    userId: string,
    name: string,
    members: string[],
  ) {
      const userObjectId = new Types.ObjectId(userId);

      const memberIds = [
        ...new Set([...members, userId]),
      ].map(id => new Types.ObjectId(id));

      const group = await this.groupModel.create({
        name,
        members: memberIds,
        createdBy: userObjectId,
      });

      return group;
    }

  /* =====================================================
     DELETE GROUP CHAT
  ===================================================== */

  async deleteGroup(myId: string, groupId: string) {
    const myObjectId = new Types.ObjectId(myId);
    const groupObjectId = new Types.ObjectId(groupId);

    await this.messageModel.updateMany(
      {
        roomId: groupObjectId,
        isGroup: true,
      },
      {
        $addToSet: { deletedBy: myObjectId },
      },
    );

    await this.groupModel.updateOne(
      { _id: groupObjectId },
      {
        $addToSet: { deletedBy: myObjectId },
      },
    );

    return { success: true };
  }
}