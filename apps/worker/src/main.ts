import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

// No HTTP server: the worker only consumes jobs.
const app = await NestFactory.createApplicationContext(AppModule);
app.enableShutdownHooks();
new Logger('Bootstrap').log('Worker started');
