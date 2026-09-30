-- Схема второй базы (учётки, листы, сброс пароля, привязки, ключи). Выполнять в базе dnd_users (USE dnd_users;) до деплоя.
-- Снято с базы разработки; безопасно запускать повторно (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS `user` (
  `id` varchar(36) COLLATE utf8mb4_general_ci NOT NULL,
  `email` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `password` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `isDeleted` tinyint NOT NULL DEFAULT '0',
  `createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `loginAt` datetime DEFAULT NULL,
  `isAdmin` tinyint NOT NULL DEFAULT '0',
  `nickname` varchar(255) COLLATE utf8mb4_general_ci NOT NULL DEFAULT '',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `character_sheet` (
  `updatedAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  `id` varchar(36) COLLATE utf8mb4_general_ci NOT NULL,
  `userId` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_general_ci NOT NULL DEFAULT '',
  `data` json NOT NULL,
  `createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `IDX_a07ddb2ead802a29ac7f80968a` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `password_reset` (
  `id` varchar(36) COLLATE utf8mb4_general_ci NOT NULL,
  `userId` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `tokenHash` varchar(64) COLLATE utf8mb4_general_ci NOT NULL,
  `expiresAt` datetime NOT NULL,
  `usedAt` datetime DEFAULT NULL,
  `createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_dc6908de54eb09f588adfdb285` (`tokenHash`),
  KEY `IDX_05baebe80e9f8fab8207eda250` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `user_identity` (
  `id` varchar(36) COLLATE utf8mb4_general_ci NOT NULL,
  `userId` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `provider` varchar(20) COLLATE utf8mb4_general_ci NOT NULL,
  `providerUserId` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `IDX_e6fd6fd9f93b61e512284b658e` (`provider`,`providerUserId`),
  KEY `IDX_6d46a525c55104a04b24cb6639` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `user_passkey` (
  `id` varchar(512) COLLATE utf8mb4_general_ci NOT NULL,
  `userId` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `publicKey` text COLLATE utf8mb4_general_ci NOT NULL,
  `counter` bigint NOT NULL DEFAULT '0',
  `transports` json DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_general_ci NOT NULL DEFAULT '',
  `createdAt` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `lastUsedAt` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `IDX_e34332f6df76720f7208cd5c04` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

