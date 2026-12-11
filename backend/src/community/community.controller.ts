import { Body, Controller, Delete, Get, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { CommunityService } from './community.service';
import { CreateCommunityCommentDto, CreateCommunityPostDto, LikeCommunityPostDto } from './community.dto';

type Req = { user?: { userId?: string; role?: string } };

@Controller('community')
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @SkipThrottle()
  @Get('posts')
  @UseGuards(OptionalJwtAuthGuard)
  list(@Query() query: Record<string, string>, @Request() req: Req) {
    return this.community.listPosts(query, req.user);
  }

  /** Admin HQ list of every post. */
  @Get('admin/posts')
  @UseGuards(AuthGuard('jwt'))
  adminList(@Query() query: Record<string, string>, @Request() req: Req) {
    return this.community.adminListPosts(query, req.user);
  }

  @Post('posts')
  @UseGuards(AuthGuard('jwt'))
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  create(@Body() dto: CreateCommunityPostDto, @Request() req: Req) {
    return this.community.createPost(dto, req.user);
  }

  @Delete('posts/:id')
  @UseGuards(AuthGuard('jwt'))
  remove(@Param('id') id: string, @Request() req: Req) {
    return this.community.deletePost(id, req.user);
  }

  @Post('posts/:id/like')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  like(@Param('id') id: string, @Body() dto: LikeCommunityPostDto, @Request() req: Req) {
    return this.community.toggleLike(id, req.user, dto.deviceId);
  }

  @SkipThrottle()
  @Get('posts/:id/comments')
  comments(@Param('id') id: string) {
    return this.community.listComments(id);
  }

  @Post('posts/:id/comments')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  comment(@Param('id') id: string, @Body() dto: CreateCommunityCommentDto, @Request() req: Req) {
    return this.community.addComment(id, dto, req.user);
  }

  @Delete('comments/:id')
  @UseGuards(AuthGuard('jwt'))
  removeComment(@Param('id') id: string, @Request() req: Req) {
    return this.community.deleteComment(id, req.user);
  }
}
