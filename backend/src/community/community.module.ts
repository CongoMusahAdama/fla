import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { User, UserSchema } from '../users/schemas/user.schema';
import { CommunityController } from './community.controller';
import { CommunityService } from './community.service';
import {
  CommunityComment,
  CommunityCommentSchema,
  CommunityLike,
  CommunityLikeSchema,
  CommunityPost,
  CommunityPostSchema,
} from './community.schemas';

@Module({
  imports: [
    forwardRef(() => AuthModule),
    NotificationsModule,
    MongooseModule.forFeature([
      { name: CommunityPost.name, schema: CommunityPostSchema },
      { name: CommunityComment.name, schema: CommunityCommentSchema },
      { name: CommunityLike.name, schema: CommunityLikeSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [CommunityController],
  providers: [CommunityService],
})
export class CommunityModule {}
