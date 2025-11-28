# Damn Vulnerable NodeJS Application

FROM node:20
LABEL MAINTAINER="Subash SN"

WORKDIR /app

RUN groupadd -r appuser && useradd -m -r -g appuser appuser

COPY package*.json ./

RUN npm install && npm install -g nodemon

COPY . .

RUN chown -R appuser:appuser /app /home/appuser

USER appuser

CMD ["bash", "/app/entrypoint.sh"]