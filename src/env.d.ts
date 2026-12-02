/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    user: {
      id: number;
      username: string;
      displayName: string;
      nameNo: number;
      bio: string;
      createdAt: string;
      avatar: string | null;
      admin: boolean;
    } | null;
  }
}
