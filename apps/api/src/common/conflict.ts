import { Prisma } from '@hookflow/database';
import { ConflictException } from '@nestjs/common';

/** Turns a unique constraint violation into a 409 with a useful message. */
export async function conflictOnDuplicate<T>(
  work: Promise<T>,
  message: string,
): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(message);
    }
    throw error;
  }
}
