// =============================================================
// Jenkinsfile — CI/CD cho Car E-commerce
//
// Tài liệu cài đặt / vận hành: docs/CI_JENKINS.md
// Các file liên quan:
//   jenkins/Dockerfile              image Jenkins + Docker CLI + Node + Maven
//   jenkins/plugins.txt             plugin cài sẵn
//   docker-compose.jenkins.yml      chạy Jenkins container
//   scripts/deploy.sh               deploy trên EC2 (pull + up + smoke test + rollback)
//   docker-compose.yml              compose gốc
//   docker-compose.prod.yml         overlay production
//
// Luồng:
//   mọi branch : install/typecheck/build frontend + test 6 service + build image
//   branch main: push image lên Docker Hub (nếu PUSH_IMAGES=true)
//   branch main: deploy EC2 (nếu DEPLOY=true) + smoke test public URL
// =============================================================

def SERVICES = [
    'auth-service',
    'customer-service',
    'order-service',
    'car-service',
    'inventory-service',
    'payment-service'
]

def isDefaultImagePrefix(String prefix) {
    return !prefix?.trim() || prefix.trim() == 'your-dockerhub-user'
}

pipeline {
    agent any

    options {
        timestamps()
        timeout(time: 90, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '20', daysToKeepStr: '30'))
        disableConcurrentBuilds()
    }

    parameters {
        string(
            name: 'IMAGE_PREFIX',
            defaultValue: 'dothaison1',
            description: 'Docker Hub namespace. Image sẽ là <prefix>/auth-service, <prefix>/frontend...'
        )
        string(
            name: 'PUBLIC_API_BASE_URL',
            defaultValue: 'http://16.176.169.184:8080/api/v1',
            description: 'URL API public mà trình duyệt gọi (thường là https://<domain>/api/v1 hoặc http://<EC2-IP>:8080/api/v1)'
        )
        booleanParam(
            name: 'USE_MOCK_API',
            defaultValue: false,
            description: 'Bật mock API trong bundle frontend (nên bật: catalog/lái thử/OTP vẫn dùng mock)'
        )
        booleanParam(
            name: 'PUSH_IMAGES',
            defaultValue: true,
            description: 'Push image lên Docker Hub (chỉ áp dụng cho branch main)'
        )
        booleanParam(
            name: 'DEPLOY',
            defaultValue: true,
            description: 'Deploy lên EC2 sau khi push (chỉ branch main, bắt buộc PUSH_IMAGES=true)'
        )
        booleanParam(
            name: 'DEPLOY_GIT_PULL',
            defaultValue: true,
            description: 'Trên EC2: git pull --ff-only trước khi deploy (tắt nếu server không phải git repo)'
        )
        booleanParam(
            name: 'ROLLBACK_ON_FAILURE',
            defaultValue: true,
            description: 'Tự rollback về image tag đang chạy nếu deploy/healthcheck thất bại'
        )
        string(
            name: 'DEPLOY_USER',
            defaultValue: 'ubuntu',
            description: 'SSH user của EC2'
        )
        string(
            name: 'DEPLOY_HOST',
            defaultValue: '16.176.169.184',
            description: 'IP hoặc DNS của EC2'
        )
        string(
            name: 'DEPLOY_PATH',
            defaultValue: '/opt/car-ecommerce',
            description: 'Thư mục repo trên EC2 (chứa docker-compose.yml + scripts/deploy.sh)'
        )
        string(
            name: 'PUBLIC_URL',
            defaultValue: 'http://16.176.169.184:3000',
            description: 'URL public để smoke test, ví dụ http://<EC2-IP>:3000'
        )
    }

    environment {
        DOCKERHUB_CREDENTIALS = 'dockerhub-credentials'
        SSH_CREDENTIALS      = 'ec2-ssh-key'
        DOCKER_BUILDKIT      = '1'
    }

    stages {
        stage('Prepare') {
            steps {
                script {
                    env.IMAGE_PREFIX = params.IMAGE_PREFIX?.trim() ?: 'your-dockerhub-user'
                    env.API_BASE     = params.PUBLIC_API_BASE_URL?.trim() ?: 'http://localhost:8080/api/v1'
                    env.GIT_SHA      = sh(script: 'git rev-parse --short=7 HEAD', returnStdout: true).trim()
                    env.IMAGE_TAG    = "${env.BUILD_NUMBER}-${env.GIT_SHA}"
                    env.SHOULD_PUSH  = (env.BRANCH_NAME == 'main' && params.PUSH_IMAGES && !isDefaultImagePrefix(env.IMAGE_PREFIX)) ? 'true' : 'false'
                    env.SHOULD_DEPLOY = (env.SHOULD_PUSH == 'true' && params.DEPLOY && params.DEPLOY_HOST?.trim()) ? 'true' : 'false'

                    echo "Branch=${env.BRANCH_NAME}"
                    echo "Image prefix=${env.IMAGE_PREFIX}"
                    echo "Image tag=${env.IMAGE_TAG}"
                    echo "Frontend API=${env.API_BASE}"
                    echo "Push=${env.SHOULD_PUSH} Deploy=${env.SHOULD_DEPLOY}"

                    if (params.DEPLOY && env.SHOULD_DEPLOY != 'true') {
                        echo 'CẢNH BÁO: DEPLOY=true nhưng thiếu DEPLOY_HOST, hoặc PUSH_IMAGES/IMAGE_PREFIX chưa hợp lệ -> bỏ qua deploy.'
                    }
                }
            }
        }

        stage('Validate compose + scripts') {
            steps {
                sh '''
                    set -e
                    bash -n scripts/deploy.sh
                    IMAGE_PREFIX=ci-check IMAGE_TAG=ci-check \
                        docker compose -f docker-compose.yml -f docker-compose.prod.yml config -q
                '''
            }
        }

        stage('Frontend: install, typecheck, build') {
            steps {
                sh '''
                    npm ci
                    npm run typecheck
                    npm run build
                '''
            }
        }

        stage('Backend: test (parallel)') {
            steps {
                script {
                    def jobs = [:]
                    for (svc in SERVICES) {
                        def service = svc
                        jobs[service] = {
                            dir(service) {
                                sh 'mvn -B -ntp test'
                            }
                        }
                    }
                    parallel jobs
                }
            }
        }

        stage('Docker: build images (parallel)') {
            steps {
                script {
                    def builds = [:]
                    for (svc in SERVICES) {
                        def service = svc
                        builds[service] = {
                            sh "docker build -t '${env.IMAGE_PREFIX}/${service}:${env.IMAGE_TAG}' ./${service}"
                        }
                    }
                    builds['frontend'] = {
                        sh """
                            docker build \
                                -t '${env.IMAGE_PREFIX}/frontend:${env.IMAGE_TAG}' \
                                --build-arg NEXT_PUBLIC_API_BASE_URL=/api \
                                --build-arg NEXT_PUBLIC_API_TIMEOUT=15000 \
                                --build-arg NEXT_PUBLIC_USE_MOCK_API=${params.USE_MOCK_API} \
                                --build-arg NEXT_PUBLIC_USE_BACKEND_SERVICES=true \
                                --build-arg NEXT_PUBLIC_AUTH_API_URL=${env.API_BASE} \
                                --build-arg NEXT_PUBLIC_CUSTOMER_API_URL=${env.API_BASE} \
                                --build-arg NEXT_PUBLIC_ORDER_API_URL=${env.API_BASE} \
                                --build-arg NEXT_PUBLIC_ADMIN_CAR_API_URL=${env.API_BASE} \
                                --build-arg NEXT_PUBLIC_ADMIN_INVENTORY_API_URL=${env.API_BASE} \
                                --build-arg NEXT_PUBLIC_PAYMENT_API_URL=${env.API_BASE} \
                                .
                        """
                    }
                    parallel builds
                }
            }
        }

        stage('Docker: push to Docker Hub') {
            when {
                expression { env.SHOULD_PUSH == 'true' }
            }
            steps {
                withCredentials([usernamePassword(
                    credentialsId: env.DOCKERHUB_CREDENTIALS,
                    usernameVariable: 'DOCKER_USER',
                    passwordVariable: 'DOCKER_PASS'
                )]) {
                    sh '''
                        set -e
                        echo "$DOCKER_PASS" | docker login -u "$DOCKER_USER" --password-stdin

                        for image in auth-service customer-service order-service car-service inventory-service payment-service frontend; do
                            docker tag "$IMAGE_PREFIX/$image:$IMAGE_TAG" "$IMAGE_PREFIX/$image:latest"
                            docker push "$IMAGE_PREFIX/$image:$IMAGE_TAG"
                            docker push "$IMAGE_PREFIX/$image:latest"
                        done

                        docker logout
                    '''
                }
            }
        }

        stage('Publish image metadata') {
            steps {
                sh 'printf "%s\\n" "$IMAGE_PREFIX/*:$IMAGE_TAG" > image-tag.txt'
                echo "Đã build: ${env.IMAGE_PREFIX}/*:${env.IMAGE_TAG}"
            }
        }

        stage('Deploy to EC2') {
            when {
                expression { env.SHOULD_DEPLOY == 'true' }
            }
            steps {
                sshagent([env.SSH_CREDENTIALS]) {
                    sh """
                        ssh -o StrictHostKeyChecking=accept-new ${params.DEPLOY_USER}@${params.DEPLOY_HOST} "
                            set -e
                            cd '${params.DEPLOY_PATH}'
                            if [ '${params.DEPLOY_GIT_PULL}' = 'true' ]; then
                                git fetch --prune origin main
                                git checkout -q main
                                git pull --ff-only origin main
                            fi
                            IMAGE_PREFIX='${env.IMAGE_PREFIX}' \\
                            IMAGE_TAG='${env.IMAGE_TAG}' \\
                            GIT_SHA='${env.GIT_SHA}' \\
                            ROLLBACK_ON_FAILURE='${params.ROLLBACK_ON_FAILURE}' \\
                            ./scripts/deploy.sh
                        "
                    """
                }
            }
        }

        stage('Smoke test (public URL)') {
            when {
                expression { env.SHOULD_DEPLOY == 'true' && params.PUBLIC_URL?.trim() }
            }
            steps {
                sh """
                    echo "Chờ frontend nhận traffic..."
                    sleep 5
                    curl -fsS --connect-timeout 5 --max-time 15 \
                        --retry 10 --retry-delay 5 --retry-connrefused \
                        '${params.PUBLIC_URL}/api/health'
                    echo
                """
            }
        }
    }

    post {
        always {
            junit allowEmptyResults: true, testResults: '**/target/surefire-reports/*.xml'
            archiveArtifacts artifacts: 'image-tag.txt, **/target/surefire-reports/*.xml', allowEmptyArchive: true
        }
        success {
            echo "PIPELINE OK — image: ${env.IMAGE_PREFIX}/*:${env.IMAGE_TAG} (push=${env.SHOULD_PUSH}, deploy=${env.SHOULD_DEPLOY})"
        }
        failure {
            echo "PIPELINE FAILED — xem log từng stage ở trên. Nếu deploy đã chạy, kiểm tra rollback trong log EC2."
        }
    }
}
