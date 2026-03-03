import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema({ timestamps: true, collection: 'messenger' })
export class Message {
  @Prop({ type: Types.ObjectId, ref: 'Group' })
  roomId: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: true,
  })
  nguoiGui: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    default: null,
  })
  nguoiNhan: Types.ObjectId;

  @Prop({ default: false })
  isGroup: boolean;

  @Prop()
  noiDung: string;

  @Prop({ default: false })
  daDoc: boolean;

  @Prop([{ type: Types.ObjectId, ref: 'User' }])
  deletedBy: Types.ObjectId[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const MessageSchema = SchemaFactory.createForClass(Message);