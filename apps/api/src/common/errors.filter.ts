import { type ArgumentsHost, Catch, type ExceptionFilter, HttpStatus } from '@nestjs/common';
import { QueueError } from '@baari/queue';
import type { Response } from 'express';

/** The queue rules know nothing about HTTP, so their errors are translated here. */
@Catch(QueueError)
export class QueueErrorFilter implements ExceptionFilter<QueueError> {
  catch(error: QueueError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    response.status(HttpStatus.CONFLICT).json({ message: error.message });
  }
}
