FROM debian:trixie-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
        cmake g++ libcurl4-openssl-dev libdrogon-dev libjsoncpp-dev libssl-dev ninja-build pkg-config \
        libbrotli-dev libc-ares-dev libhiredis-dev libmariadb-dev libpq-dev \
        libsqlite3-dev libyaml-cpp-dev uuid-dev zlib1g-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY CMakeLists.txt .
COPY src/ src/
RUN cmake -S . -B /out -G Ninja -DCMAKE_BUILD_TYPE=Release \
    && cmake --build /out --parallel 2

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates libcurl4t64 libdrogon1t64 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /out/university_companion /app/university_companion
COPY data/syllabus.json data/syllabus.json
COPY web/ web/
RUN install -d -m 700 -o 65532 -g 65532 /app/uploads
ENV PORT=10000
EXPOSE 10000
USER 65532:65532
CMD ["/app/university_companion"]
