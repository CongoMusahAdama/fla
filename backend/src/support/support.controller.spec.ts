import { Test, TestingModule } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import { SupportController, AddDisputeMessageDto, UpdateDisputeStatusDto } from './support.controller';
import { SupportService } from './support.service';

describe('SupportController', () => {
  let controller: SupportController;
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const validate = (metatype: any, value: any) => pipe.transform(value, { type: 'body', metatype });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SupportController],
      providers: [{ provide: SupportService, useValue: {} }],
    }).compile();

    controller = module.get<SupportController>(SupportController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('validates dispute messages', async () => {
    await expect(validate(AddDisputeMessageDto, { message: 'hi', attachments: ['https://res.cloudinary.com/x.png'] })).resolves.toBeDefined();
    await expect(validate(AddDisputeMessageDto, { message: 'x'.repeat(2001) })).rejects.toBeDefined();
    await expect(validate(AddDisputeMessageDto, { message: 'hi', attachments: ['http://evil.test/x.png'] })).rejects.toBeDefined();
    await expect(validate(AddDisputeMessageDto, { message: 'hi', attachments: Array(6).fill('https://a.test/x.png') })).rejects.toBeDefined();
  });

  it('only accepts known dispute statuses', async () => {
    await expect(validate(UpdateDisputeStatusDto, { status: 'resolved' })).resolves.toBeDefined();
    await expect(validate(UpdateDisputeStatusDto, { status: 'hacked' })).rejects.toBeDefined();
  });
});
