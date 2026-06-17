$(document).ready(function () {
    injectAuthStyle();
    bindAuthSwitch();

    $('#registe-btn').on('click', function (event) {
        event.preventDefault();
        ensureRegisterValidator();
        var validator = $('#registeform').data('bootstrapValidator');
        validator.validate();
        if (validator.isValid()) {
            $.ajax({
                type: 'post',
                url: '/register',
                data: $('#registeform').serialize(),
                dataType: 'json',
                success: function (result) {
                    if (result['valid'] == '0') {
                        alert(result['msg']);
                        resetValidator('#registeform');
                    } else {
                        window.location.href = '/user/' + result['msg'];
                    }
                }
            });
        }
    });

    $('#login-btn').on('click', function (event) {
        event.preventDefault();
        ensureLoginValidator();
        var validator = $('#loginform').data('bootstrapValidator');
        validator.validate();
        if (validator.isValid()) {
            $.ajax({
                type: 'post',
                url: '/login',
                data: $('#loginform').serialize(),
                dataType: 'json',
                success: function (result) {
                    if (result['valid'] == '0') {
                        alert(result['msg']);
                        resetValidator('#loginform');
                    } else {
                        window.location.replace('/user/' + result['msg']);
                    }
                }
            });
        }
    });

    $('#logout').on('click', function (event) {
        event.preventDefault();
        $.ajax({
            url: '/logout',
            type: 'get',
            dataType: 'json',
            success: function (res) {
                alert(res['msg']);
                if (res['valid'] == '1') {
                    window.location.href = '/';
                }
            }
        });
    });
});

function injectAuthStyle() {
    if ($('#auth-page-style').length) {
        return;
    }

    $('head').append(`
<style id="auth-page-style">
    .login_form {
        margin-top: 96px;
    }

    .login_form .modal-dialog {
        max-width: 430px;
        transform: translateY(16px) scale(0.98);
        transition: transform 220ms ease, opacity 220ms ease;
    }

    .login_form.show .modal-dialog,
    .login_form.in .modal-dialog {
        transform: translateY(0) scale(1);
    }

    .login_form.auth-leaving .modal-dialog {
        opacity: 0;
        transform: translateY(10px) scale(0.985);
    }

    .login_form .modal-content {
        overflow: hidden;
        border: 0;
        border-radius: 22px;
        background: #fff;
        box-shadow: 0 24px 70px rgba(30, 38, 80, 0.22);
    }

    .login_form .modal-content::before {
        content: "";
        display: block;
        height: 86px;
        background: #6974df;
    }

    .login_form .modal-body.m-header {
        position: absolute;
        top: 0;
        right: 0;
        z-index: 3;
        padding: 12px 14px;
    }

    .login_form .close {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        color: #fff;
        opacity: 0.92;
        text-shadow: none;
        transition: background-color 160ms ease, opacity 160ms ease;
    }

    .login_form .close:hover {
        background: rgba(255, 255, 255, 0.16);
        opacity: 1;
    }

    .login_form .modal-title {
        margin-top: -38px;
        padding: 0 34px;
        text-align: center;
    }

    .login_form .modal-title h1 {
        margin: 0;
        color: #2d3441;
        font-size: 28px;
        font-weight: 700;
        letter-spacing: 0;
    }

    .login_form .modal-title h1::after {
        content: "优质房源服务平台";
        display: block;
        margin-top: 10px;
        color: #a9afb9;
        font-size: 14px;
        font-weight: 400;
    }

    .login_form .modal-body:not(.m-header) {
        padding: 28px 46px 38px;
    }

    .login_form .form-group {
        margin-bottom: 16px;
    }

    .login_form .form-info {
        margin-bottom: 7px;
        color: #586070;
        font-size: 14px;
        font-weight: 500;
    }

    .login_form .form-control {
        height: 44px;
        border: 1px solid #e5e9f0;
        border-radius: 12px;
        background: #f8fafc;
        color: #2d3441;
        box-shadow: none;
        transition: border-color 160ms ease, background-color 160ms ease, box-shadow 160ms ease;
    }

    .login_form .form-control:focus {
        border-color: #6974df;
        background: #fff;
        box-shadow: 0 0 0 4px rgba(105, 116, 223, 0.12);
    }

    .login_form .text-right {
        text-align: center !important;
    }

    .login_form .btn-primary {
        min-width: 174px;
        height: 46px;
        margin-top: 4px;
        border: 0;
        border-radius: 999px;
        background: #06c167;
        box-shadow: 0 12px 28px rgba(6, 193, 103, 0.28);
        font-weight: 700;
        transition: transform 160ms ease, box-shadow 160ms ease, background-color 160ms ease;
    }

    .login_form .btn-primary:hover,
    .login_form .btn-primary:focus {
        background: #05ad5d;
        box-shadow: 0 14px 32px rgba(6, 193, 103, 0.34);
        transform: translateY(-1px);
    }

    .login_form .btn-danger {
        display: none;
    }

    .login_form .switch-info {
        display: block;
        margin-top: 14px;
        color: #a9afb9;
        font-size: 13px;
        text-align: center;
        text-decoration: none;
        transition: color 160ms ease;
    }

    .login_form .switch-info:hover {
        color: #6974df;
    }

    .login_form .help-block {
        margin-top: 6px;
        margin-bottom: 0;
        color: #d9534f;
        font-size: 12px;
    }

    .modal-backdrop.show,
    .modal-backdrop.in {
        opacity: 0.34;
    }
</style>`);
}

function bindAuthSwitch() {
    $('.switch-info').on('click', function (event) {
        var targetSelector = $(this).attr('data-target');
        if (!targetSelector || !$(targetSelector).length) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();

        var currentModal = $(this).closest('.modal');
        var targetModal = $(targetSelector);
        currentModal.addClass('auth-leaving');

        setTimeout(function () {
            currentModal.removeClass('auth-leaving').modal('hide');
            targetModal.one('shown.bs.modal', function () {
                $(this).find('input:visible:first').trigger('focus');
            });
            targetModal.modal('show');
        }, 150);
    });
}

function resetValidator(formSelector) {
    var validatorObj = $(formSelector).data('bootstrapValidator');
    if (validatorObj) {
        validatorObj.destroy();
        $(formSelector).data('bootstrapValidator', null);
    }
}

function ensureRegisterValidator() {
    if ($('#registeform').data('bootstrapValidator')) {
        return;
    }

    $('#registeform').bootstrapValidator({
        message: 'This value is not valid',
        fields: {
            username: {
                validators: {
                    notEmpty: {message: '用户名不能为空'},
                    stringLength: {min: 6, max: 15, message: '用户名长度必须在6到15位之间'},
                    regexp: {regexp: /^[a-zA-Z0-9_\\.]+$/, message: '用户名只能包含字母、数字和下划线'},
                    different: {field: 'password', message: '用户名不能与密码相同'}
                }
            },
            email: {
                validators: {
                    notEmpty: {message: '邮箱不能为空'},
                    emailAddress: {message: '无效的邮箱地址'}
                }
            },
            password: {
                validators: {
                    notEmpty: {message: '密码不能为空'},
                    identical: {field: 'confirmPassword', message: '两次密码不一致'},
                    different: {field: 'username', message: '密码不能与用户名相同'}
                }
            },
            confirmPassword: {
                validators: {
                    notEmpty: {message: '确认密码不能为空'},
                    identical: {field: 'password', message: '两次密码不一致'},
                    different: {field: 'username', message: '确认密码不能与用户名相同'}
                }
            }
        }
    });
}

function ensureLoginValidator() {
    if ($('#loginform').data('bootstrapValidator')) {
        return;
    }

    $('#loginform').bootstrapValidator({
        message: 'This value is not valid',
        fields: {
            username: {
                validators: {
                    notEmpty: {message: '用户名不能为空'},
                    stringLength: {min: 6, max: 15, message: '用户名长度必须在6到15位之间'},
                    regexp: {regexp: /^[a-zA-Z0-9_\\.]+$/, message: '用户名只能包含字母、数字和下划线'}
                }
            },
            password: {
                validators: {
                    notEmpty: {message: '密码不能为空'},
                    different: {field: 'username', message: '密码不能与用户名相同'}
                }
            }
        }
    });
}
