FROM alpine:3.25.0
ARG PB_VERSION=0.40.6
RUN apk add --no-cache ca-certificates unzip wget \
 && wget -q https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip -O /tmp/pb.zip \
 && unzip -q /tmp/pb.zip -d /pb && rm /tmp/pb.zip
# The headless browser that turns invoices and payslips into PDFs (pb_hooks/gtg_pdf.js), and the documents' fonts.
RUN apk add --no-cache chromium fontconfig font-liberation
COPY pdf/fonts /usr/share/fonts/gtg
COPY pdf/check.html /tmp/check.html
# The image is only built when it can really make a PDF.
RUN fc-cache -f && timeout 60 chromium --headless --no-sandbox --disable-gpu --disable-dev-shm-usage --user-data-dir=/tmp/pc --no-pdf-header-footer --print-to-pdf=/tmp/check.pdf file:///tmp/check.html \
 && head -c 5 /tmp/check.pdf | grep -q '%PDF-' && fc-list | grep -q Archivo && rm -rf /tmp/pc /tmp/check.*
COPY pb_hooks /pb/pb_hooks
COPY pb_migrations /pb/pb_migrations
COPY pb_public /pb/pb_public
EXPOSE 8090
CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb/pb_data", "--hooksDir=/pb/pb_hooks", "--migrationsDir=/pb/pb_migrations", "--publicDir=/pb/pb_public"]
