import { isSafeSvgContent, matchesImageMagicBytes } from '@/lib/server-security';
import { auth } from '@clerk/nextjs/server';
import { put } from '@vercel/blob';
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

const MIME_TO_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

/**
 * POST /api/upload
 * Handles authenticated file uploads to Vercel Blob Storage
 */
export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get the file from the form data
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    // Validate file type against allowlist
    const safeExtension = MIME_TO_EXTENSION[file.type];
    if (!safeExtension) {
      return NextResponse.json(
        {
          error: 'Invalid file type',
          details: `Allowed types: ${Object.keys(MIME_TO_EXTENSION).join(', ')}`,
        },
        { status: 400 }
      );
    }

    // Validate file size (10MB max)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size <= 0 || file.size > maxSize) {
      return NextResponse.json(
        {
          error: 'Invalid file size',
          details: `Maximum size: ${maxSize / 1024 / 1024}MB`,
        },
        { status: 400 }
      );
    }

    // Verify file content matches declared image type
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    if (file.type === 'image/svg+xml') {
      const svgText = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      if (!isSafeSvgContent(svgText)) {
        return NextResponse.json(
          { error: 'SVG contains disallowed or unsafe content' },
          { status: 400 }
        );
      }
    } else if (!matchesImageMagicBytes(bytes, file.type)) {
      return NextResponse.json(
        { error: 'File contents do not match the declared image type' },
        { status: 400 }
      );
    }

    // Generate unpredictable filename with server-derived extension
    const filename = `upload_${crypto.randomUUID()}.${safeExtension}`;
    const blobPath = `images/${filename}`;

    // Upload to Vercel Blob
    const blob = await put(blobPath, Buffer.from(arrayBuffer), {
      access: 'public',
      contentType: file.type,
    });

    console.log('✅ File uploaded to Vercel Blob:', blob.url);

    return NextResponse.json({
      url: blob.url,
      pathname: blob.pathname,
      contentType: blob.contentType || file.type,
      size: file.size,
    });
  } catch (error) {
    console.error('🔴 Upload error:', error);
    return NextResponse.json(
      { error: 'Upload failed' },
      { status: 500 }
    );
  }
}

// Configure route to handle larger files
export const runtime = 'nodejs';
export const maxDuration = 60; // 60 seconds
