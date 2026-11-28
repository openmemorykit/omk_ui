FROM alpine:3.22
RUN apk add --no-cache lua5.4 lua5.4-dev luarocks5.4 build-base \
 && luarocks-5.4 install busted 2.2.0-1 \
 && luarocks-5.4 install dkjson 2.8-1
