import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema({ collection: 'users' })
export class User {
  @Prop()
  name: string;

  @Prop()
  username: string;

  @Prop()
  password: string;

  @Prop()
  department: string;

  @Prop()
  email: string;

  @Prop({ type: Types.ObjectId, ref: 'Role' })
  role: Types.ObjectId;

  @Prop([{ type: Types.ObjectId, ref: 'Permission' }])
  permissions: Types.ObjectId[];

  @Prop()
  avatar: string;

  @Prop([{ type: Types.ObjectId, ref: 'User' }])
  friends: Types.ObjectId[];

  @Prop([{ type: Types.ObjectId, ref: 'User' }])
  friendRequests: Types.ObjectId[];

  @Prop([{ type: Types.ObjectId, ref: 'User' }])
  sentRequests: Types.ObjectId[];
}

export const UserSchema = SchemaFactory.createForClass(User);