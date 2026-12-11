import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../auth/guards/auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { UserContext } from '../auth/interfaces/user-context.interface.js';
import { AdminService } from './admin.service.js';

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
@Controller('api/v1')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('admin/users')
  @ApiOperation({ summary: 'Admin: paginated user directory' })
  listUsers(@Query() q: Record<string, string | undefined>) {
    return this.admin.listUsers(q);
  }

  @Get('admin/roles/permissions')
  @ApiOperation({ summary: 'Admin: role to permission matrix' })
  rolePermissions() {
    return this.admin.rolePermissions();
  }

  @Get('admin/users/:id/roles')
  userRoles(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.userRoles(id);
  }

  @Patch('admin/users/:id/role')
  updateRoles(@CurrentUser() user: UserContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>) {
    return this.admin.updateRoles(user.id, id, body ?? {});
  }

  @Patch('admin/users/:id/status')
  updateStatus(@CurrentUser() user: UserContext, @Param('id', ParseUUIDPipe) id: string, @Body() body: Record<string, unknown>) {
    return this.admin.updateStatus(user.id, id, body ?? {});
  }

  @Get('listings/moderation/queue')
  @ApiOperation({ summary: 'Admin: listing moderation queue' })
  moderationQueue(@Query() q: Record<string, string | undefined>) {
    return this.admin.moderationQueue(q);
  }
}
