# Include inside the HTTPS server only. Requires nginx http_auth_request_module.
location = /oil/api/lottery/scan {
    limit_except POST { deny all; }
    auth_request /_oil_ticket_auth;
    client_max_body_size 1m;
    client_body_buffer_size 1100k;
    client_body_in_file_only off;
    client_body_timeout 5s;
    access_log off;
    proxy_request_buffering off;
    proxy_http_version 1.1;
    proxy_buffering off;
    proxy_next_upstream off;
    proxy_cache off;
    proxy_read_timeout 4s;
    proxy_pass_request_headers off;
    proxy_set_header Content-Type $content_type;
    proxy_set_header X-Ticket-Game $http_x_ticket_game;
    proxy_pass http://127.0.0.1:8797/scan;
}
location = /_oil_ticket_auth {
    internal;
    proxy_method POST;
    proxy_pass_request_body off;
    proxy_set_header Content-Length "";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_pass http://127.0.0.1:8788/api/lottery/scan;
}
