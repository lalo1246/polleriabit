CREATE DATABASE IF NOT EXISTS `polleriabit`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE DATABASE IF NOT EXISTS `polleriabit_test`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

GRANT ALL PRIVILEGES ON `polleriabit`.* TO 'polleriabit'@'%';
GRANT ALL PRIVILEGES ON `polleriabit_test`.* TO 'polleriabit'@'%';
FLUSH PRIVILEGES;
