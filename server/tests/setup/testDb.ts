import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

let replSet: MongoMemoryReplSet | null = null;

/**
 * Starts an in-memory single-node MongoDB replica set and connects Mongoose.
 * A replica set is required because auth, user, purchaseOrder, salesOrder,
 * and transfer controllers execute multi-document MongoDB transactions.
 */
export const connectTestDB = async (): Promise<void> => {
  replSet = await MongoMemoryReplSet.create({
    binary: {
      // Pin to MongoDB 7.0 LTS for reliable Windows 10 compatibility (8.3.x fails with 0xC0000139 on Win10 22H2)
      version: process.env.MONGOMS_VERSION || '7.0.14',
    },
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = replSet.getUri();
  await mongoose.connect(uri);
};

/**
 * Deletes all documents from every collection while preserving indexes.
 */
export const clearTestDB = async (): Promise<void> => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
};

/**
 * Closes the Mongoose connection and stops the in-memory replica set.
 */
export const disconnectTestDB = async (): Promise<void> => {
  await mongoose.connection.close();
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
};
