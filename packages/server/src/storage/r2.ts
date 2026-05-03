import "dotenv/config";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || "";
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || "";
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || "";
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || "";
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL || "";

let r2Client: S3Client | null = null;

function getR2Client(): S3Client | null {
    if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME) {
        return null;
    }
    if (!r2Client) {
        r2Client = new S3Client({
            region: "auto",
            endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
            credentials: {
                accessKeyId: R2_ACCESS_KEY_ID,
                secretAccessKey: R2_SECRET_ACCESS_KEY,
            },
        });
    }
    return r2Client;
}

export function isR2Configured(): boolean {
    return !!(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET_NAME);
}

export async function uploadResume(
    userId: string,
    fileBuffer: Buffer,
    fileName: string,
): Promise<{ key: string } | null> {
    const client = getR2Client();
    if (!client) {
        console.log("[R2] R2 not configured, skipping resume upload");
        return null;
    }

    const ext = fileName.split(".").pop() || "pdf";
    const key = `resumes/${userId}/${Date.now()}.${ext}`;
    try {
        await client.send(
            new PutObjectCommand({
                Bucket: R2_BUCKET_NAME,
                Key: key,
                Body: fileBuffer,
                ContentType: "application/pdf",
            }),
        );
        console.log(`[R2] Uploaded resume ${key}`);
        return { key };
    } catch (err) {
        console.error(`[R2] Resume upload failed for ${key}:`, (err as Error).message);
        return null;
    }
}

export async function uploadProfilePicture(
    slug: string,
    imageBuffer: Buffer,
    contentType: string = "image/jpeg",
): Promise<string | null> {
    const client = getR2Client();
    if (!client) {
        console.log("[R2] R2 not configured, skipping pfp upload");
        return null;
    }

    const key = `pfp/${slug}`;
    try {
        await client.send(
            new PutObjectCommand({
                Bucket: R2_BUCKET_NAME,
                Key: key,
                Body: imageBuffer,
                ContentType: contentType,
            }),
        );
        const url = R2_PUBLIC_URL
            ? `${R2_PUBLIC_URL.replace(/\/$/, "")}/${key}`
            : `https://${R2_BUCKET_NAME}.${R2_ACCOUNT_ID}.r2.dev/${key}`;
        console.log(`[R2] Uploaded ${key}`);
        return url;
    } catch (err) {
        console.error(`[R2] Upload failed for ${key}:`, (err as Error).message);
        return null;
    }
}
