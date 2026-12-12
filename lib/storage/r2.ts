import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  HeadObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { hasR2Config, serverEnv } from "@/lib/env";

let cachedClient: S3Client | undefined;

export class R2NotConfiguredError extends Error {
  constructor() {
    super("R2 server credentials are not configured.");
    this.name = "R2NotConfiguredError";
  }
}

export function getR2Client() {
  if (!hasR2Config()) throw new R2NotConfiguredError();
  cachedClient ??= new S3Client({
    endpoint: serverEnv.r2Endpoint,
    region: serverEnv.r2Region,
    forcePathStyle: true,
    credentials: { accessKeyId: serverEnv.r2AccessKeyId!, secretAccessKey: serverEnv.r2SecretAccessKey! },
  });
  return cachedClient;
}

export function newObjectKey(userId: string, kind: "originals" | "clips" | "temporary") {
  const date = new Date().toISOString().slice(0, 10);
  return `users/${userId}/${kind}/${date}/${randomUUID()}`;
}

function bucket() {
  if (!serverEnv.r2BucketName) throw new R2NotConfiguredError();
  return serverEnv.r2BucketName;
}

export async function createMultipartUpload(key: string, contentType: string) {
  const response = await getR2Client().send(new CreateMultipartUploadCommand({
    Bucket: bucket(), Key: key, ContentType: contentType,
  }));
  if (!response.UploadId) throw new Error("R2 did not return a multipart upload ID.");
  return response.UploadId;
}

export async function signUploadPart(key: string, uploadId: string, partNumber: number) {
  const command = new UploadPartCommand({ Bucket: bucket(), Key: key, UploadId: uploadId, PartNumber: partNumber });
  return getSignedUrl(getR2Client(), command, { expiresIn: 900 });
}

export async function completeMultipartUpload(key: string, uploadId: string, parts: Array<{ partNumber: number; etag: string }>) {
  return getR2Client().send(new CompleteMultipartUploadCommand({
    Bucket: bucket(), Key: key, UploadId: uploadId,
    MultipartUpload: { Parts: parts.map(({ partNumber, etag }) => ({ PartNumber: partNumber, ETag: etag })) },
  }));
}

export async function abortMultipartUpload(key: string, uploadId: string) {
  return getR2Client().send(new AbortMultipartUploadCommand({ Bucket: bucket(), Key: key, UploadId: uploadId }));
}

export async function headMediaObject(key: string) {
  return getR2Client().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
}

export async function signedPrivateDownload(key: string, expiresIn: number, fileName: string, disposition: "attachment" | "inline" = "attachment") {
  const command = new GetObjectCommand({
    Bucket: bucket(), Key: key, ResponseContentDisposition: `${disposition}; filename="${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
  });
  return getSignedUrl(getR2Client(), command, { expiresIn: Math.max(1, Math.min(900, expiresIn)) });
}

export async function deleteMediaObject(key: string) {
  return getR2Client().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

export async function downloadMediaObject(key: string) {
  return getR2Client().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
}

export async function uploadMediaFile(key: string, filePath: string, contentType = "video/mp4") {
  const info = await stat(filePath);
  await getR2Client().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: createReadStream(filePath), ContentLength: info.size, ContentType: contentType }));
  return info.size;
}
