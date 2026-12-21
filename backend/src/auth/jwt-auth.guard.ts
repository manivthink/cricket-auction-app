import { Injectable, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest(err: any, user: any, info: any, context: ExecutionContext) {
    const authenticated = super.handleRequest(err, user, info, context);
    if (!authenticated || authenticated.role !== 'OPERATOR') {
      throw new ForbiddenException('Operator access required');
    }
    return authenticated;
  }
}
