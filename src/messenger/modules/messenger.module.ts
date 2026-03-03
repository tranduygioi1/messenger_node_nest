import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MessengerController } from '../controllers/messenger.controller';
import { MessengerService } from '../services/messenger.service';
import { Message, MessageSchema } from '../schemas/message.schema';
import { User, UserSchema } from '../schemas/user.schema';
import { Group, GroupSchema } from '../schemas/group.schema';
import { AuthModule } from 'src/auth/auth.module';
import { MessengerGateway } from '../gateway/messenger.gateway';

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: Message.name, schema: MessageSchema },
      { name: User.name, schema: UserSchema },
      { name: Group.name, schema: GroupSchema },
    ]),
  ],
  controllers: [MessengerController],
  providers: [MessengerService, MessengerGateway],
})
export class MessengerModule {}