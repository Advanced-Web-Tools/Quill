<?php

namespace Quill\controllers;

use admin\Admin;
use Dashboard\api\page\DashboardControllerBase;
use response\Response;

/** Uses Dashboard authentication and enforces Quill's permission level. */
abstract class QuillControllerBase extends DashboardControllerBase
{
    public const PERMISSION_LEVEL = 3;

    final protected function checkAuth(): void
    {
        parent::checkAuth();
        if (!(new Admin())->checkPermission(self::PERMISSION_LEVEL)) {
            Response::make(403, 'You do not have permission to use Quill.')->data([])->asJson()
                ->header('Cache-Control', 'private, no-store')->send();
            exit;
        }
    }
}
